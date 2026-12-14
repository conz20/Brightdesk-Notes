import Foundation
import CoreFoundation
#if canImport(CoreText)
import CoreText
#endif

public struct SystemFontCollection: Codable, Equatable {
    public let source: String
    public let platform: String
    public let provider: String
    public let families: [SystemFontFamily]
}

public struct SystemFontFamily: Codable, Equatable {
    public let familyName: String
    public let faces: [SystemFontFace]
}

public struct SystemFontFace: Codable, Equatable {
    public let faceName: String
    public let postScriptName: String?
    public let style: String
    public let weight: Int
    public let italic: Bool
    public let oblique: Bool
    public let axes: [SystemFontAxis]
    public let languages: [String]?
}

public struct SystemFontAxis: Codable, Equatable {
    public let tag: String
    public let min: Double
    public let defaultValue: Double
    public let max: Double

    enum CodingKeys: String, CodingKey {
        case tag
        case min
        case defaultValue = "default"
        case max
    }
}

enum DiscoveryError: Error, CustomStringConvertible {
    case collectionUnavailable
    case invalidFontDescriptor

    var description: String {
        switch self {
        case .collectionUnavailable:
            return "Core Text could not create the available-font collection."
        case .invalidFontDescriptor:
            return "Core Text returned an invalid font descriptor."
        }
    }
}

func openTypeAxisTag(_ value: UInt32) -> String? {
    let bytes: [UInt8] = [
        UInt8((value >> 24) & 0xff),
        UInt8((value >> 16) & 0xff),
        UInt8((value >> 8) & 0xff),
        UInt8(value & 0xff)
    ]
    guard bytes.allSatisfy({ (0x20...0x7e).contains($0) }),
          let tag = String(bytes: bytes, encoding: .ascii) else {
        return nil
    }
    return tag
}

/// Converts Core Text's documented -1...1 normalized weight trait to a
/// conventional CSS weight. This is an estimate when no real wght axis exists.
func cssWeight(fromCoreText value: Double) -> Int {
    let normalized = min(1.0, max(-1.0, value))
    let mapped = normalized < 0
        ? 400.0 + (normalized * 300.0)
        : 400.0 + (normalized * 500.0)
    return min(900, max(100, Int(mapped.rounded())))
}

#if canImport(CoreText)
private func stringAttribute(
    _ descriptor: CTFontDescriptor,
    _ key: CFString
) -> String? {
    guard let value = CTFontDescriptorCopyAttribute(descriptor, key) else {
        return nil
    }
    return value as? String
}

private func number(
    in dictionary: [CFString: Any],
    key: CFString
) -> Double? {
    (dictionary[key] as? NSNumber)?.doubleValue
}

private func variationAxes(for font: CTFont) throws -> [SystemFontAxis] {
    guard let rawAxes = CTFontCopyVariationAxes(font) else {
        return []
    }
    guard let axisDictionaries = rawAxes as? [[CFString: Any]] else {
        throw DiscoveryError.invalidFontDescriptor
    }

    var seenTags = Set<String>()
    return try axisDictionaries.map { axis in
        guard
            let identifier = axis[kCTFontVariationAxisIdentifierKey] as? NSNumber,
            let minimum = number(in: axis, key: kCTFontVariationAxisMinimumValueKey),
            let defaultValue = number(in: axis, key: kCTFontVariationAxisDefaultValueKey),
            let maximum = number(in: axis, key: kCTFontVariationAxisMaximumValueKey),
            let tag = openTypeAxisTag(identifier.uint32Value),
            minimum.isFinite,
            defaultValue.isFinite,
            maximum.isFinite,
            minimum <= defaultValue,
            defaultValue <= maximum,
            seenTags.insert(tag).inserted
        else {
            throw DiscoveryError.invalidFontDescriptor
        }

        return SystemFontAxis(
            tag: tag,
            min: minimum,
            defaultValue: defaultValue,
            max: maximum
        )
    }
}

private func normalizedFace(
    from descriptor: CTFontDescriptor
) throws -> SystemFontFace {
    let displayName = stringAttribute(descriptor, kCTFontDisplayNameAttribute)
    let postScriptName = stringAttribute(descriptor, kCTFontNameAttribute)
    let styleName = stringAttribute(descriptor, kCTFontStyleNameAttribute) ?? ""
    let faceName = displayName ?? postScriptName ?? styleName
    guard !faceName.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
        throw DiscoveryError.invalidFontDescriptor
    }

    let font = CTFontCreateWithFontDescriptor(descriptor, 12.0, nil)
    let traits = CTFontDescriptorCopyAttribute(
        descriptor,
        kCTFontTraitsAttribute
    ) as? [CFString: Any] ?? [:]
    let axes = try variationAxes(for: font)
    let weightAxis = axes.first(where: { $0.tag == "wght" })

    if let weightAxis, weightAxis.defaultValue.rounded() != weightAxis.defaultValue {
        // Brightdesk's shared face contract stores wght defaults as integers.
        // Skip faces that cannot be represented exactly rather than rounding
        // a real OpenType axis value and returning incorrect metadata.
        throw DiscoveryError.invalidFontDescriptor
    }

    let rawTraitWeight = number(in: traits, key: kCTFontWeightTrait) ?? 0.0
    let traitWeight = rawTraitWeight.isFinite ? rawTraitWeight : 0.0
    let weight = weightAxis.map {
        min(1000, max(1, Int($0.defaultValue)))
    } ?? cssWeight(fromCoreText: traitWeight)

    let symbolicTraits = CTFontGetSymbolicTraits(font)
    let styleLowercase = styleName.lowercased()
    let oblique = styleLowercase.contains("oblique")
    let italic = !oblique && (
        symbolicTraits.contains(.traitItalic) ||
        styleLowercase.contains("italic")
    )
    let style = oblique ? "oblique" : (italic ? "italic" : "normal")

    let languages = (
        CTFontDescriptorCopyAttribute(descriptor, kCTFontLanguagesAttribute)
            as? [String]
    )?.filter { !$0.isEmpty }

    return SystemFontFace(
        faceName: faceName,
        postScriptName: postScriptName,
        style: style,
        weight: weight,
        italic: italic,
        oblique: oblique,
        axes: axes.sorted { $0.tag < $1.tag },
        languages: languages?.isEmpty == false ? Array(Set(languages ?? [])).sorted() : nil
    )
}

/// Returns whether a Core Text registration scope is private to this process.
func shouldExcludeProcessRegisteredFont(scope: CTFontManagerScope) -> Bool {
    scope == .process
}

/// Enumerates fonts available to this macOS process through Core Text.
/// Font data remains owned by macOS and is never copied or uploaded.
public func enumerateSystemFonts() throws -> SystemFontCollection {
    let collection = CTFontCollectionCreateFromAvailableFonts(nil)
    guard let descriptors = CTFontCollectionCreateMatchingFontDescriptors(collection) else {
        throw DiscoveryError.collectionUnavailable
    }

    var groupedFaces: [String: [SystemFontFace]] = [:]
    var seenFaces = Set<String>()
    let count = CFArrayGetCount(descriptors)

    for index in 0..<count {
        guard let value = CFArrayGetValueAtIndex(descriptors, index) else {
            continue
        }
        let descriptor = unsafeBitCast(value, to: CTFontDescriptor.self)

        // Classify each URL-backed face using Core Text's supported macOS
        // registration-scope API. A process-only registration may be an
        // application-private font, so do not report it as a system font.
        // Descriptors without a source URL cannot be safely classified.
        guard
            let fontURL = CTFontDescriptorCopyAttribute(
                descriptor,
                kCTFontURLAttribute
            ) as? URL,
            !shouldExcludeProcessRegisteredFont(
                scope: CTFontManagerGetScopeForURL(fontURL as CFURL)
            )
        else {
            continue
        }

        guard let familyName = stringAttribute(
            descriptor,
            kCTFontFamilyNameAttribute
        ), !familyName.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
            continue
        }
        let postScriptName = stringAttribute(descriptor, kCTFontNameAttribute)
        let identity = familyName + "\u{1f}" + (postScriptName ?? familyName)
        guard seenFaces.insert(identity).inserted,
              let face = try? normalizedFace(from: descriptor) else {
            continue
        }
        groupedFaces[familyName, default: []].append(face)
    }

    let families = groupedFaces.keys.sorted().map { familyName in
        let faces = (groupedFaces[familyName] ?? []).sorted {
            if $0.faceName != $1.faceName {
                return $0.faceName < $1.faceName
            }
            if $0.weight != $1.weight {
                return $0.weight < $1.weight
            }
            return $0.style < $1.style
        }
        return SystemFontFamily(familyName: familyName, faces: faces)
    }

    return SystemFontCollection(
        source: "system",
        platform: "macos",
        provider: "macos-coretext",
        families: families
    )
}
#else
/// Native enumeration is available only on macOS builds that link Core Text.
public func enumerateSystemFonts() throws -> SystemFontCollection {
    throw NSError(domain: "BrightdeskFontDiscovery", code: 1, userInfo: [NSLocalizedDescriptionKey: "Core Text system font discovery is supported only on macOS."])
}
#endif
