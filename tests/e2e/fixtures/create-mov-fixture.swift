// Generate a synthetic H.264 QuickTime fixture on macOS; no user recording is used.
// swift create-mov-fixture.swift sample-h264.mov
import AVFoundation
import CoreVideo
import Foundation

let output = URL(fileURLWithPath: CommandLine.arguments[1])
let writer = try AVAssetWriter(outputURL: output, fileType: .mov)
let input = AVAssetWriterInput(mediaType: .video, outputSettings: [
    AVVideoCodecKey: AVVideoCodecType.h264,
    AVVideoWidthKey: 160,
    AVVideoHeightKey: 96,
])
let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: [
    kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32ARGB,
    kCVPixelBufferWidthKey as String: 160,
    kCVPixelBufferHeightKey as String: 96,
])
writer.add(input)
guard writer.startWriting() else { fatalError("Cannot start writer") }
writer.startSession(atSourceTime: .zero)
for frame in 0..<30 {
    while !input.isReadyForMoreMediaData { Thread.sleep(forTimeInterval: 0.01) }
    var buffer: CVPixelBuffer?
    guard CVPixelBufferCreate(kCFAllocatorDefault, 160, 96, kCVPixelFormatType_32ARGB, nil, &buffer) == kCVReturnSuccess,
          let buffer else { fatalError("Cannot create frame") }
    CVPixelBufferLockBaseAddress(buffer, [])
    let bytes = CVPixelBufferGetBaseAddress(buffer)!.assumingMemoryBound(to: UInt8.self)
    let stride = CVPixelBufferGetBytesPerRow(buffer)
    for y in 0..<96 { for x in 0..<160 {
        let offset = y * stride + x * 4
        bytes[offset] = 255
        bytes[offset + 1] = UInt8(20 + frame * 3)
        bytes[offset + 2] = UInt8(100 + x / 2)
        bytes[offset + 3] = UInt8(40 + y)
    } }
    CVPixelBufferUnlockBaseAddress(buffer, [])
    guard adaptor.append(buffer, withPresentationTime: CMTime(value: Int64(frame), timescale: 30)) else {
        fatalError("Cannot append frame")
    }
}
input.markAsFinished()
let completed = DispatchSemaphore(value: 0)
writer.finishWriting { completed.signal() }
completed.wait()
guard writer.status == .completed else { fatalError("Cannot finish movie: \(String(describing: writer.error))") }
print("Synthetic H.264 MOV created")
