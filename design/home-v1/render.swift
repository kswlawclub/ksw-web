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
        if work == widths.count * 2 { NSApp.terminate(nil); return }
        let design = work < widths.count ? "A" : "B", width = widths[work % widths.count]
        let rect = NSRect(x:0,y:0,width:width,height:width == 1440 ? 900 : 844)
        let conf = WKWebViewConfiguration()
        conf.websiteDataStore = .nonPersistent()
        web = WKWebView(frame:rect,configuration:conf)
        window = NSWindow(contentRect:rect,styleMask:.borderless,backing:.buffered,defer:false)
        window.isReleasedWhenClosed = false
        window.contentView = web
        web.navigationDelegate = self
        let html = try String(contentsOf:dir.appendingPathComponent(design+".html"),encoding:.utf8)
        web.loadHTMLString(html,baseURL:nil)
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        Task { @MainActor in
            do {
                let design = work < widths.count ? "A" : "B", width = widths[work % widths.count]
                func check(_ expression:String) async throws {
                    let result = try await webView.evaluateJavaScript(expression)
                    guard (result as? Bool) == true else { throw NSError(domain:"Failed: "+expression,code:1) }
                }
                @MainActor func snapshot(_ suffix:String) async throws {
                    let config = WKSnapshotConfiguration()
                    config.snapshotWidth = NSNumber(value:width)
                    let shot = try await webView.takeSnapshot(configuration:config)
                    guard let bitmap = shot.tiffRepresentation.flatMap({NSBitmapImageRep(data:$0)}),
                          let png = bitmap.representation(using:.png,properties:[:]) else { throw NSError(domain:"PNG",code:1) }
                    try png.write(to:dir.appendingPathComponent("\(design)-\(width)\(suffix).png"))
                }
                try await check("innerWidth === \(width) && document.documentElement.scrollWidth === innerWidth")
                try await check("document.querySelector('.cover').naturalWidth > 0 && document.querySelector('.brand img').naturalWidth > 0")
                try await check("!notice.hidden && document.querySelector('#dismiss').getBoundingClientRect().height >= 44")
                if width == 375 || width == 390 || width == 1440 { try await snapshot("") }
                if width < 760 {
                    try await check("menu.focus(); menu.click(); navigation.open && navigation.contains(document.activeElement)")
                    try await check("navigation.querySelector('[data-close]').click(); !navigation.open && document.activeElement === menu")
                }
                try await check("notice.querySelector('[data-details]').click(); detail.open && document.querySelector('#detail-title').textContent === 'นัดพบข้างสนาม'")
                try await check("detail.querySelector('[data-close]').click(); !detail.open")
                try await check("document.querySelector('#dismiss').click(); notice.hidden && notice.getBoundingClientRect().height === 0")
                if width == 390 { try await snapshot("-dismissed") }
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
