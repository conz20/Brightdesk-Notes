#define WIN32_LEAN_AND_MEAN
#define NOMINMAX
#include <windows.h>
#include <objbase.h>
#include <dwrite.h>
#include <dwrite_3.h>
#include <wrl/client.h>

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdlib>
#include <climits>
#include <cstdint>
#include <exception>
#include <iomanip>
#include <iostream>
#include <map>
#include <sstream>
#include <stdexcept>
#include <string>
#include <tuple>
#include <vector>
#include <utility>

using Microsoft::WRL::ComPtr;

namespace {

constexpr UINT32 kMaximumFamilies = 10000;
constexpr UINT32 kMaximumFonts = 100000;
constexpr UINT32 kMaximumAxesPerFont = 128;
constexpr size_t kMaximumJsonBytes = 12 * 1024 * 1024;
constexpr UINT32 kMaximumFontNameCharacters = 1024;

struct Axis {
    std::string tag;
    float minimum = 0.0f;
    float defaultValue = 0.0f;
    float maximum = 0.0f;
};

struct Face {
    std::string faceName;
    std::string postScriptName;
    std::string style;
    int weight = 400;
    bool italic = false;
    bool oblique = false;
    std::vector<Axis> axes;
};

struct Family {
    std::string familyName;
    std::vector<Face> faces;
};

std::string hresult_text(HRESULT result) {
    std::ostringstream stream;
    stream << "HRESULT 0x" << std::hex << std::uppercase
           << static_cast<unsigned long>(result);
    return stream.str();
}

void require_success(HRESULT result, const char* operation) {
    if (FAILED(result)) {
        throw std::runtime_error(std::string(operation) + " failed: " + hresult_text(result));
    }
}

std::string utf8_from_wide(const std::wstring& value) {
    if (value.empty()) return {};
    if (value.size() > static_cast<size_t>(INT_MAX)) {
        throw std::runtime_error("DirectWrite returned an oversized font name.");
    }

    int required = WideCharToMultiByte(
        CP_UTF8,
        WC_ERR_INVALID_CHARS,
        value.data(),
        static_cast<int>(value.size()),
        nullptr,
        0,
        nullptr,
        nullptr
    );
    if (required <= 0) {
        throw std::runtime_error("A DirectWrite font name could not be converted to UTF-8.");
    }

    std::string result(static_cast<size_t>(required), '\0');
    int written = WideCharToMultiByte(
        CP_UTF8,
        WC_ERR_INVALID_CHARS,
        value.data(),
        static_cast<int>(value.size()),
        result.data(),
        required,
        nullptr,
        nullptr
    );
    if (written != required) {
        throw std::runtime_error("A DirectWrite font name was only partially converted to UTF-8.");
    }
    return result;
}

std::wstring localized_text(IDWriteLocalizedStrings* strings) {
    if (!strings || strings->GetCount() == 0) return {};

    UINT32 index = 0;
    BOOL exists = FALSE;
    wchar_t localeName[LOCALE_NAME_MAX_LENGTH] = {};
    if (GetUserDefaultLocaleName(localeName, LOCALE_NAME_MAX_LENGTH) > 0) {
        if (FAILED(strings->FindLocaleName(localeName, &index, &exists))) {
            exists = FALSE;
        }
    }

    if (!exists) {
        if (FAILED(strings->FindLocaleName(L"en-us", &index, &exists))) {
            exists = FALSE;
        }
    }
    if (!exists) index = 0;

    UINT32 length = 0;
    HRESULT result = strings->GetStringLength(index, &length);
    if (FAILED(result) || length > kMaximumFontNameCharacters) return {};

    std::wstring value(static_cast<size_t>(length) + 1, L'\0');
    result = strings->GetString(index, value.data(), length + 1);
    if (FAILED(result)) return {};
    value.resize(length);
    return value;
}

std::wstring localized_family_name(IDWriteFontFamily* family) {
    ComPtr<IDWriteLocalizedStrings> names;
    require_success(family->GetFamilyNames(names.GetAddressOf()),
                    "IDWriteFontFamily::GetFamilyNames");
    return localized_text(names.Get());
}

std::wstring informational_name(
    IDWriteFont* font,
    DWRITE_INFORMATIONAL_STRING_ID nameId
) {
    ComPtr<IDWriteLocalizedStrings> names;
    BOOL exists = FALSE;
    HRESULT result = font->GetInformationalStrings(nameId, names.GetAddressOf(), &exists);
    if (FAILED(result) || !exists || !names) return {};
    return localized_text(names.Get());
}

static_assert(
    DWRITE_FONT_AXIS_TAG_WEIGHT == DWRITE_MAKE_FONT_AXIS_TAG('w', 'g', 'h', 't'),
    "DirectWrite axis tags must use the documented OpenType tag encoding"
);

bool axis_tag_text(DWRITE_FONT_AXIS_TAG axisTag, std::string& output) {
    const std::uint32_t value = static_cast<std::uint32_t>(axisTag);
    // DirectWrite uses DWRITE_MAKE_FONT_AXIS_TAG: first character is the
    // least-significant byte, unlike the Core Text CFNumber encoding.
    const std::array<unsigned char, 4> bytes = {
        static_cast<unsigned char>(value & 0xff),
        static_cast<unsigned char>((value >> 8) & 0xff),
        static_cast<unsigned char>((value >> 16) & 0xff),
        static_cast<unsigned char>((value >> 24) & 0xff)
    };

    for (unsigned char byte : bytes) {
        if (byte < 0x20 || byte > 0x7e) return false;
    }
    output.assign(bytes.begin(), bytes.end());
    return true;
}

bool variable_axes_for_face(
    IDWriteFontFace* face,
    int& weight,
    std::vector<Axis>& output
) {
    ComPtr<IDWriteFontFace5> face5;
    if (FAILED(face->QueryInterface(IID_PPV_ARGS(face5.GetAddressOf())))) {
        return true; // Older Windows versions can enumerate static face metadata.
    }

    ComPtr<IDWriteFontResource> resource;
    if (FAILED(face5->GetFontResource(resource.GetAddressOf()))) {
        return false;
    }

    const UINT32 axisCount = resource->GetFontAxisCount();
    if (axisCount == 0) return true;
    if (axisCount > kMaximumAxesPerFont) return false;

    std::vector<DWRITE_FONT_AXIS_RANGE> ranges(axisCount);
    std::vector<DWRITE_FONT_AXIS_VALUE> defaults(axisCount);
    if (FAILED(resource->GetFontAxisRanges(ranges.data(), axisCount)) ||
        FAILED(resource->GetDefaultFontAxisValues(defaults.data(), axisCount))) {
        return false;
    }

    std::vector<Axis> axes;
    axes.reserve(axisCount);

    for (UINT32 index = 0; index < axisCount; ++index) {
        if ((resource->GetFontAxisAttributes(index) &
             DWRITE_FONT_AXIS_ATTRIBUTES_VARIABLE) == 0) {
            continue;
        }

        if (defaults[index].axisTag != ranges[index].axisTag) return false;

        std::string tag;
        if (!axis_tag_text(ranges[index].axisTag, tag)) return false;
        if (std::any_of(axes.begin(), axes.end(), [&](const Axis& existing) {
                return existing.tag == tag;
            })) {
            return false;
        }

        const double minimum = ranges[index].minValue;
        const double defaultValue = defaults[index].value;
        const double maximum = ranges[index].maxValue;
        if (!std::isfinite(minimum) ||
            !std::isfinite(defaultValue) ||
            !std::isfinite(maximum) ||
            minimum >= maximum ||
            minimum > defaultValue ||
            defaultValue > maximum) {
            return false;
        }

        if (tag == "wght") {
            if (std::fabs(defaultValue - std::round(defaultValue)) > 0.0001 ||
                defaultValue < 1.0 ||
                defaultValue > 1000.0) {
                return false;
            }
            weight = static_cast<int>(std::round(defaultValue));
        }

        axes.push_back(Axis{
            tag,
            static_cast<float>(minimum),
            static_cast<float>(defaultValue),
            static_cast<float>(maximum)
        });
    }

    std::sort(axes.begin(), axes.end(), [](const Axis& left, const Axis& right) {
        return left.tag < right.tag;
    });
    output = std::move(axes);
    return true;
}

Face make_face(IDWriteFont* font) {
    Face result;
    const DWRITE_FONT_STYLE dwriteStyle = font->GetStyle();
    result.italic = dwriteStyle == DWRITE_FONT_STYLE_ITALIC;
    result.oblique = dwriteStyle == DWRITE_FONT_STYLE_OBLIQUE;
    result.style = result.oblique ? "oblique" : (result.italic ? "italic" : "normal");
    result.weight = static_cast<int>(font->GetWeight());

    const std::wstring fullName = informational_name(
        font,
        DWRITE_INFORMATIONAL_STRING_FULL_NAME
    );
    const std::wstring postScriptName = informational_name(
        font,
        DWRITE_INFORMATIONAL_STRING_POSTSCRIPT_NAME
    );

    if (!fullName.empty()) {
        result.faceName = utf8_from_wide(fullName);
    }
    if (!postScriptName.empty()) {
        result.postScriptName = utf8_from_wide(postScriptName);
    }

    ComPtr<IDWriteFontFace> face;
    require_success(font->CreateFontFace(face.GetAddressOf()),
                    "IDWriteFont::CreateFontFace");
    if (!variable_axes_for_face(face.Get(), result.weight, result.axes)) {
        throw std::runtime_error("DirectWrite returned unsupported or malformed font-axis metadata.");
    }

    if (result.faceName.empty()) {
        result.faceName = result.postScriptName;
    }
    if (result.faceName.empty()) {
        result.faceName = "Unnamed DirectWrite face";
    }

    if (result.weight < 1 || result.weight > 1000) {
        throw std::runtime_error("DirectWrite returned a font weight outside the supported range.");
    }
    return result;
}

std::vector<Family> enumerate_system_fonts() {
    ComPtr<IDWriteFactory> factory;
    require_success(
        DWriteCreateFactory(
            DWRITE_FACTORY_TYPE_SHARED,
            __uuidof(IDWriteFactory),
            reinterpret_cast<IUnknown**>(factory.GetAddressOf())
        ),
        "DWriteCreateFactory"
    );

    ComPtr<IDWriteFontCollection> collection;
    require_success(
        factory->GetSystemFontCollection(collection.GetAddressOf(), FALSE),
        "IDWriteFactory::GetSystemFontCollection"
    );

    const UINT32 familyCount = collection->GetFontFamilyCount();
    if (familyCount > kMaximumFamilies) {
        throw std::runtime_error("DirectWrite system font family count exceeded the safety limit.");
    }

    std::map<std::string, std::vector<Face>> grouped;
    UINT32 totalFonts = 0;
    size_t collectedNameBytes = 0;

    for (UINT32 familyIndex = 0; familyIndex < familyCount; ++familyIndex) {
        ComPtr<IDWriteFontFamily> family;
        require_success(
            collection->GetFontFamily(familyIndex, family.GetAddressOf()),
            "IDWriteFontCollection::GetFontFamily"
        );

        const std::wstring familyWide = localized_family_name(family.Get());
        if (familyWide.empty()) continue;
        const std::string familyName = utf8_from_wide(familyWide);

        const UINT32 fontCount = family->GetFontCount();
        if (fontCount > kMaximumFonts - totalFonts) {
            throw std::runtime_error("DirectWrite system font face count exceeded the safety limit.");
        }
        totalFonts += fontCount;

        for (UINT32 fontIndex = 0; fontIndex < fontCount; ++fontIndex) {
            ComPtr<IDWriteFont> font;
            require_success(
                family->GetFont(fontIndex, font.GetAddressOf()),
                "IDWriteFontFamily::GetFont"
            );

            // Require DirectWrite 3 locality information and include only
            // complete local files. Remote/partial cloud fonts are excluded;
            // no download queue or file-fragment API is called.
            ComPtr<IDWriteFont3> font3;
            if (FAILED(font.As(&font3))) continue;
            if (font3->GetLocality() != DWRITE_LOCALITY_LOCAL) continue;

            Face face = make_face(font.Get());
            const bool newFamily = grouped.find(familyName) == grouped.end();
            const size_t additionalNameBytes =
                face.faceName.size() +
                face.postScriptName.size() +
                (newFamily ? familyName.size() : 0);
            if (additionalNameBytes > kMaximumJsonBytes - collectedNameBytes) {
                throw std::runtime_error("DirectWrite font-name data exceeded the safety limit.");
            }
            collectedNameBytes += additionalNameBytes;
            grouped[familyName].push_back(std::move(face));
        }
    }

    std::vector<Family> families;
    families.reserve(grouped.size());
    for (auto& entry : grouped) {
        auto& faces = entry.second;
        std::sort(faces.begin(), faces.end(), [](const Face& left, const Face& right) {
            return std::tie(left.faceName, left.style, left.weight, left.postScriptName) <
                   std::tie(right.faceName, right.style, right.weight, right.postScriptName);
        });
        faces.erase(
            std::unique(faces.begin(), faces.end(), [](const Face& left, const Face& right) {
                return left.faceName == right.faceName &&
                       left.style == right.style &&
                       left.weight == right.weight &&
                       left.postScriptName == right.postScriptName;
            }),
            faces.end()
        );
        if (!faces.empty()) {
            families.push_back(Family{entry.first, std::move(faces)});
        }
    }

    return families;
}

void json_string(std::ostream& output, const std::string& value) {
    output.put('"');
    for (unsigned char character : value) {
        switch (character) {
        case '"': output << "\\\""; break;
        case '\\': output << "\\\\"; break;
        case '\b': output << "\\b"; break;
        case '\f': output << "\\f"; break;
        case '\n': output << "\\n"; break;
        case '\r': output << "\\r"; break;
        case '\t': output << "\\t"; break;
        default:
            if (character < 0x20) {
                output << "\\u" << std::hex << std::setw(4) << std::setfill('0')
                       << static_cast<unsigned int>(character) << std::dec;
            } else {
                output.put(static_cast<char>(character));
            }
        }
    }
    output.put('"');
}

void ensure_json_size(std::ostringstream& output) {
    const std::streamoff position = static_cast<std::streamoff>(output.tellp());
    if (position < 0 ||
        static_cast<std::uint64_t>(position) > kMaximumJsonBytes) {
        throw std::runtime_error("DirectWrite JSON output exceeded the safety limit.");
    }
}

std::string to_json(const std::vector<Family>& families) {
    std::ostringstream output;
    output << "{\"source\":\"system\",\"platform\":\"windows\","
              "\"provider\":\"windows-directwrite\",\"families\":[";

    bool firstFamily = true;
    for (const Family& family : families) {
        if (!firstFamily) output << ',';
        firstFamily = false;
        output << "{\"familyName\":";
        json_string(output, family.familyName);
        output << ",\"faces\":[";
        bool firstFace = true;

        for (const Face& face : family.faces) {
            if (!firstFace) output << ',';
            firstFace = false;
            output << "{\"faceName\":";
            json_string(output, face.faceName);
            if (!face.postScriptName.empty()) {
                output << ",\"postScriptName\":";
                json_string(output, face.postScriptName);
            }
            output << ",\"style\":\"" << face.style
                   << "\",\"weight\":" << face.weight
                   << ",\"italic\":" << (face.italic ? "true" : "false")
                   << ",\"oblique\":" << (face.oblique ? "true" : "false")
                   << ",\"axes\":[";

            bool firstAxis = true;
            for (const Axis& axis : face.axes) {
                if (!firstAxis) output << ',';
                firstAxis = false;
                output << "{\"tag\":";
                json_string(output, axis.tag);
                output << ",\"min\":" << axis.minimum
                       << ",\"default\":" << axis.defaultValue
                       << ",\"max\":" << axis.maximum << '}';
            }
            output << "]}";
        }
        output << "]}";
        ensure_json_size(output);
    }

    output << "]}\n";
    ensure_json_size(output);
    return output.str();
}

class ComApartment {
public:
    ComApartment() {
        HRESULT result = CoInitializeEx(nullptr, COINIT_MULTITHREADED);
        require_success(result, "CoInitializeEx");
        initialized_ = true;
    }
    ~ComApartment() {
        if (initialized_) CoUninitialize();
    }
    ComApartment(const ComApartment&) = delete;
    ComApartment& operator=(const ComApartment&) = delete;
private:
    bool initialized_ = false;
};

} // namespace

int main(int argc, char**) {
    if (argc != 1) {
        std::cerr << "Usage: brightdesk-directwrite-discovery.exe\n";
        return EXIT_FAILURE;
    }

    try {
        ComApartment apartment;
        const auto families = enumerate_system_fonts();
        std::cout << to_json(families);
        if (!std::cout) {
            std::cerr << "Brightdesk DirectWrite: failed to write JSON output.\n";
            return EXIT_FAILURE;
        }
        return EXIT_SUCCESS;
    } catch (const std::exception& error) {
        std::cerr << "Brightdesk DirectWrite: " << error.what() << '\n';
        return EXIT_FAILURE;
    }
}
