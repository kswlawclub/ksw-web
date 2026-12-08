// macOS offline document renderer. No Chrome profile, session, network or web server.
import AppKit
import WebKit

@MainActor final class Review: NSObject, WKNavigationDelegate {
    let dir = URL(fileURLWithPath: "design/home-v1/private-preview", isDirectory: true)
    let widths = [360,375,390,430,1440]
    var work = 0
    var web: WKWebView!
    var window: NSWindow!
    func next() throws {
        if work == widths.count { NSApp.terminate(nil); return }
        let design = "C", width = widths[work]
        let rect = NSRect(x:0,y:0,width:width,height:width == 1440 ? 900 : 844)
        let conf = WKWebViewConfiguration()
        conf.websiteDataStore = .nonPersistent()
        web = WKWebView(frame:rect,configuration:conf)
        window = NSWindow(contentRect:rect,styleMask:.borderless,backing:.buffered,defer:false)
        window.isReleasedWhenClosed = false
        let canvas=NSView(frame:rect)
        canvas.addSubview(web)
        window.contentView = canvas
        web.navigationDelegate = self
        let html = try String(contentsOf:dir.appendingPathComponent(design+".html"),encoding:.utf8)
        web.loadHTMLString(html,baseURL:nil)
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        Task { @MainActor in
            do {
                let design = "C", width = widths[work]
                func check(_ expression:String) async throws {
                    let result = try await webView.evaluateJavaScript(expression)
                    guard (result as? Bool) == true else { throw NSError(domain:"Failed: "+expression,code:1) }
                }
                @MainActor func fullPage() async throws {
                    let height = try await webView.evaluateJavaScript("document.documentElement.scrollHeight") as! Int
                    // Resize the document surface, not the Mac window (limited to screen height).
                    webView.setFrameSize(NSSize(width:width,height:height))
                    try await Task.sleep(nanoseconds:150_000_000)
                    try await check("innerWidth === \(width) && Math.ceil(innerHeight) >= Math.floor(document.querySelector('footer').getBoundingClientRect().bottom) && document.documentElement.scrollWidth === innerWidth")
                    let config = WKSnapshotConfiguration()
                    config.snapshotWidth = NSNumber(value:width)
                    let shot = try await webView.takeSnapshot(configuration:config)
                    guard let bitmap = shot.tiffRepresentation.flatMap({NSBitmapImageRep(data:$0)}), let cg = bitmap.cgImage,
                          let ctx = CGContext(data:nil,width:width,height:height,bitsPerComponent:8,bytesPerRow:0,space:CGColorSpaceCreateDeviceRGB(),bitmapInfo:CGImageAlphaInfo.noneSkipLast.rawValue) else { throw NSError(domain:"Snapshot",code:1) }
                    ctx.interpolationQuality = .high
                    ctx.draw(cg,in:CGRect(x:0,y:0,width:width,height:height))
                    guard let image=ctx.makeImage(), let png=NSBitmapImageRep(cgImage:image).representation(using:.png,properties:[:]) else { throw NSError(domain:"PNG",code:1) }
                    try png.write(to:dir.appendingPathComponent("\(design)-\(width)-full.png"))
                    print("Full page: \(width) x \(height)")
                }
                try await check("innerWidth === \(width) && document.documentElement.scrollWidth === innerWidth")
                try await check("[...document.querySelectorAll('main img')].every(i=>i.naturalWidth>0) && document.querySelector('.seal img').clientHeight >= 64")
                try await check("document.querySelector('.shortcuts').getBoundingClientRect().bottom < innerHeight && [...document.querySelectorAll('.quick-grid > *')].every(el=>el.clientHeight>=44)")
                try await check("!document.querySelector('dialog[open]') && document.querySelectorAll('.stories article').length === 3")
                try await check("!notice.hidden && document.querySelector('#dismiss').getBoundingClientRect().height >= 44")
                try await check("document.querySelector('.quick-grid a').hash === '#journal' && !!document.querySelector('#journal')")
                if width < 760 {
                    try await check("menu.focus(); menu.click(); navigation.open && navigation.contains(document.activeElement)")
                    try await check("navigation.querySelector('[data-close]').click(); !navigation.open && document.activeElement === menu")
                }
                try await check("notice.querySelector('[data-details]').click(); detail.open && document.querySelector('#detail-title').textContent === 'นัดพบข้างสนาม'")
                try await check("detail.querySelector('[data-close]').click(); !detail.open")
                for id in ["team","chronicle","partners","member"] {
                    try await check("document.querySelector('main [data-details=\(id)],footer [data-details=\(id)]').click(); detail.open && document.querySelector('#destination').textContent.includes('/')")
                    try await check("detail.querySelector('[data-close]').click(); !detail.open")
                }
                try await check("shots[0].focus(); shots[0].click(); album.open && document.querySelector('#counter').textContent === '1 / 3'")
                try await check("document.querySelector('#next').click(); document.querySelector('#counter').textContent === '2 / 3'")
                try await check("album.querySelector('[data-close]').click(); !album.open && document.activeElement === shots[0]")
                try await check("document.querySelector('#dismiss').click(); notice.hidden && notice.getBoundingClientRect().height === 0")
                if width == 390 || width == 1440 {
                    _ = try await webView.evaluateJavaScript("notice.hidden=false;document.activeElement.blur();scrollTo(0,0);true")
                    try await fullPage()
                }
                print("\(design) \(width): geometry, images, notice and controls PASS")
                web.navigationDelegate = nil; window.close(); web = nil; window = nil; work += 1
                try next()
            } catch { fputs("\(error)\n",stderr); exit(1) }
        }
    }
}
try MainActor.assumeIsolated {
    let app = NSApplication.shared
    app.setActivationPolicy(.accessory)
    let review = Review()
    try review.next()
    withExtendedLifetime(review) { app.run() }
}
