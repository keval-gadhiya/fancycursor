import AppKit
// Mini for the playground page: every move as see-through frames, 20 a second, drawn by the app's own engine.
let out = CommandLine.arguments[1], U = CGFloat(Double(CommandLine.arguments[2])!)
let W = Int(U * 170), H = Int(U * 130)
miniOutline = true; miniWear = Wear(stripes: true, socks: true)
func frames(_ name: String, _ n: Int, _ fn: (Int) -> MFrame) {
    try? FileManager.default.createDirectory(atPath: "\(out)/\(name)", withIntermediateDirectories: true)
    for i in 0..<n {
        let ctx = CGContext(data: nil, width: W, height: H, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
        NSGraphicsContext.current = NSGraphicsContext(cgContext: ctx, flipped: false)
        let f = fn(i); miniSnowT = CGFloat(i) / 20
        drawCat(ctx, f.q, at: CGPoint(x: CGFloat(W) * 0.42, y: CGFloat(H) * 0.12), unit: U, farF: f.farF, farB: f.farB)
        try! NSBitmapImageRep(cgImage: ctx.makeImage()!).representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: String(format: "%@/%@/%04d.png", out, name, i)))
    }
}
func act(_ name: String, _ dur: CGFloat, _ fn: (CGFloat) -> MFrame) { let n = Int((dur * 20).rounded(.up)); frames(name, n) { fn(min(CGFloat($0) / 20, dur - 0.001)) } }
frames("idle", 80) { m_idle(CGFloat($0) / 20) }
frames("walk", 16) { m_walk(CGFloat($0) / 16 * 0.72) }
frames("run", 12) { m_run(CGFloat($0) / 12 * 0.44) }
frames("sleep", 72) { m_sleep(CGFloat($0) / 20) }
frames("sit", 80) { m_sit(CGFloat($0) / 20) }
act("swatL", 0.42) { m_pawRight($0) }
act("swatR", 0.42) { m_pawLeft($0) }
act("swatBoth", 0.9) { m_bothPaws($0) }
act("roll", 0.64) { m_scrollBall($0) }
act("meow", 1.1) { at in var f = m_meow(at); f.q.sitK = ease(at / 0.15) * (1 - ease((at - 0.95) / 0.15)); return f }
act("greet", 1.6) { at in var f = m_meow(min(at < 0.6 ? at : (at < 1.1 ? 0.6 : at - 0.5), 1.099)); f.q.say = "hello!"; f.q.sitK = ease(at / 0.15) * (1 - ease((at - 1.45) / 0.15)); return f }
act("purr", 2.6) { at in var f = m_purr(at); f.q.sitK = ease(at / 0.2) * (1 - ease((at - 2.4) / 0.2)); return f }
act("dizzy", 3.6) { m_spinFall($0) }
act("wake", 1.6) { m_wakeStretch($0) }
act("lieDown", 2.1) { m_lieDown($0) }
act("ball", 5.6) { m_playBall($0) }
act("eat", 4.6) { m_eat($0) }
act("drink", 4.4) { m_drink($0) }
act("butterfly", 6.0) { m_butterfly($0) }
act("breakTime", 3.6) { m_breakTime($0) }
print("done")
