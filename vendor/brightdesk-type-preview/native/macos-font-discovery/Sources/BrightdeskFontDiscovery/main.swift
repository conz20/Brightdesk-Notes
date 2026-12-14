#if canImport(Darwin)
import Darwin
#elseif canImport(Glibc)
import Glibc
#endif
import Foundation
import BrightdeskFontDiscoveryCore

guard CommandLine.arguments.count == 1 else {
    fputs("Usage: brightdesk-font-discovery\n", stderr)
    exit(EXIT_FAILURE)
}

do {
    let collection = try enumerateSystemFonts()
    let encoder = JSONEncoder()
    encoder.outputFormatting = [.sortedKeys]
    let data = try encoder.encode(collection)
    guard let output = String(data: data, encoding: .utf8) else {
        throw CocoaError(.fileWriteInapplicableStringEncoding)
    }
    print(output)
} catch {
    fputs("Brightdesk font discovery: \(error)\n", stderr)
    exit(EXIT_FAILURE)
}
