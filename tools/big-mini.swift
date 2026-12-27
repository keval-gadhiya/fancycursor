import AppKit
// Big Mini for the website's first screen: renders a few moves as see-through frames, 20 a second.
let out = CommandLine.arguments[1], U = CGFloat(Double(CommandLine.arguments[2])!)
let W = Int(U * 150), H = Int(U * 120)
miniOutline = true; miniWear = Wear(stripes: true, socks: true)
func scene(_ name: String, _ dur: CGFloat, _ fn: (CGFloat) -> MFrame) {
    try? FileManager.default.createDirectory(atPath: "\(out)/\(name)", withIntermediateDirectories: true)
    for i in 0..<Int((dur * 20).rounded()) {
        let ctx = CGContext(data: nil, width: W, height: H, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
        NSGraphicsContext.current = NSGraphicsContext(cgContext: ctx, flipped: false)
        let t = CGFloat(i) / 20; miniSnowT = t
        let f = fn(t)
        drawCat(ctx, f.q, at: CGPoint(x: CGFloat(W) * 0.45, y: CGFloat(H) * 0.12), unit: U, farF: f.farF, farB: f.farB)
        try! NSBitmapImageRep(cgImage: ctx.makeImage()!).representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: String(format: "%@/%@/%04d.png", out, name, i)))
    }
}
scene("idle", 4.0, m_idle)
scene("sit", 4.0, m_sit)
scene("purr", 2.6) { at in var f = m_purr(at); f.q.sitK = ease(at / 0.2) * (1 - ease((at - 2.4) / 0.2)); return f }
scene("meow", 1.1) { at in var f = m_meow(at); f.q.sitK = ease(at / 0.15) * (1 - ease((at - 0.95) / 0.15)); return f }
scene("wake", 1.6, m_wakeStretch)
scene("lieDown", 2.1, m_lieDown)
scene("sleep", 3.6, m_sleep)
print("done")
