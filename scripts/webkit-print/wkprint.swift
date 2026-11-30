// Print a page through REAL WebKit (WKWebView.printOperation) to a PDF and
// report the page count. Usage:
//   swiftc -O -o /tmp/wkprint scripts/webkit-print/wkprint.swift
//   /tmp/wkprint <url> <out.pdf> <marginInches> <viewportWidth> [extraJS]
//
// iOS prints through WebKit; Playwright here has no WebKit. This is the same
// print engine on macOS. To simulate iOS ignoring our @page margin, pass
// extraJS that appends `@page{margin:0.17in}`. Found the blank-page bug
// (features/booklet-print.md, "The sheet fits inside any printer's margins").
import AppKit
import WebKit

let args = CommandLine.arguments
let url = URL(string: args[1])!
let out = URL(fileURLWithPath: args[2])
let margin = CGFloat(Double(args[3]) ?? 0) * 72
let width = CGFloat(Double(args[4]) ?? 390)
let extraJS = args.count > 5 ? args[5] : ""

let app = NSApplication.shared
app.setActivationPolicy(.prohibited)

final class Runner: NSObject, WKNavigationDelegate {
  let web: WKWebView
  let window: NSWindow
  init(width: CGFloat) {
    let cfg = WKWebViewConfiguration()
    web = WKWebView(frame: NSRect(x: 0, y: 0, width: width, height: 844), configuration: cfg)
    // iPhone UA so the page takes its iOS path.
    web.customUserAgent = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1"
    window = NSWindow(contentRect: web.frame, styleMask: [.borderless], backing: .buffered, defer: false)
    super.init()
    window.contentView = web
    web.navigationDelegate = self
  }
  func webView(_ w: WKWebView, didFinish n: WKNavigation!) { poll(0) }
  func poll(_ n: Int) {
    let js = "(document.getElementById('btn-print-count')||{}).textContent || ''"
    web.evaluateJavaScript(js) { r, _ in
      if let s = r as? String, s.contains("sheet") { self.ready() }
      else if n > 120 { print("TIMEOUT waiting for build"); exit(2) }
      else { DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { self.poll(n + 1) } }
    }
  }
  func ready() {
    let js = """
      window.print = function(){};
      document.getElementById('btn-print').click();
      \(extraJS);
      JSON.stringify({cls: document.body.className,
        spreads: document.querySelectorAll('#bk-sheets .bk-spread').length,
        label: document.getElementById('btn-print').innerText.replace(/\\s+/g,' ')})
      """
    web.evaluateJavaScript(js) { r, e in
      print("state:", r ?? "nil", e.map { "\($0)" } ?? "")
      DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { self.printPDF() }
    }
  }
  func printPDF() {
    let info = NSPrintInfo()
    info.paperSize = NSSize(width: 792, height: 612)   // Letter, landscape
    info.orientation = .landscape
    info.topMargin = margin; info.bottomMargin = margin
    info.leftMargin = margin; info.rightMargin = margin
    info.horizontalPagination = .automatic
    info.verticalPagination = .automatic
    info.jobDisposition = .save
    info.dictionary()[NSPrintInfo.AttributeKey.jobSavingURL] = out
    let op = web.printOperation(with: info)
    op.showsPrintPanel = false
    op.showsProgressPanel = false
    op.view?.frame = web.bounds
    op.runModal(for: window, delegate: self, didRun: #selector(done(_:success:contextInfo:)), contextInfo: nil)
  }
  @objc func done(_ op: NSPrintOperation, success: Bool, contextInfo: UnsafeMutableRawPointer?) {
    let doc = CGPDFDocument(out as CFURL)
    print("printed:", success, "pages:", doc?.numberOfPages ?? -1)
    exit(0)
  }
}

let runner = Runner(width: width)
runner.web.load(URLRequest(url: url))
DispatchQueue.main.asyncAfter(deadline: .now() + 90) { print("TIMEOUT"); exit(3) }
app.run()
