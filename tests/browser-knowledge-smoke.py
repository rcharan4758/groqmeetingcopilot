"""Browser test: run app port 3101 with APP_PASSWORD=test-only-password.
Uses a mocked AI endpoint; confirms known questions are zero-call and novel Qs
are cached across reloads in the same browser. No real API key is required.
"""
from playwright.sync_api import sync_playwright
import os,json
with sync_playwright() as p:
    chrome=os.getenv("CHROME_BIN")
    args=["--no-sandbox","--disable-dev-shm-usage"]
    if chrome=="/tmp/chromium": args+=["--single-process","--no-zygote"]
    browser=p.chromium.launch(executable_path=chrome,headless=True,args=args)
    ctx=browser.new_context()
    ctx.route("https://**/*",lambda r:r.abort())
    page=ctx.new_page()
    calls=[]
    def mock(route):
        body=route.request.post_data_json
        calls.append(body)
        data={"choices":[{"delta":{"content":"QUESTION: Explain Java virtual thread pinning\nANSWER: Pinning can prevent a virtual thread from unmounting from its carrier thread in some situations."}}]}
        route.fulfill(status=200,content_type="text/event-stream",headers={"X-AI-Provider":"Mock"},body="data: "+json.dumps(data)+"\n\ndata: [DONE]\n\n")
    page.route("**/api/live",mock)
    page.goto(os.getenv("TEST_URL","http://127.0.0.1:3101/"))
    assert "Gartner" not in page.locator("body").inner_text()
    page.locator("#app-password").fill("test-only-password")
    page.get_by_role("button",name="Sign in").click()
    page.get_by_text("Interview knowledge bank",exact=True).wait_for()
    def ask(q,expected):
        page.locator("#manual-question").fill(q)
        page.get_by_role("button",name="Answer",exact=True).click()
        page.wait_for_function("(text)=>document.querySelector('.live-card .response-text')?.textContent.includes(text)",arg=expected,timeout=15000)
        page.wait_for_function("!document.querySelector('.quick-question button')?.textContent.includes('Thinking')")
    ask("Tell me about yourself","Gartner")
    assert len(calls)==0
    ask("How do you handle failed messages in SQS?","DLQ")
    assert len(calls)==0
    ask("Explain Java virtual thread pinning","carrier thread")
    page.wait_for_function("JSON.parse(localStorage.getItem('meeting-copilot-learned-v1')||'[]').length===1")
    assert len(calls)==1
    page.reload()
    page.get_by_text("Interview knowledge bank",exact=True).wait_for()
    ask("Explain Java virtual thread pinning?","carrier thread")
    assert len(calls)==1
    assert "Learned draft" in page.locator(".live-card .detected").inner_text()
    page.locator(".live-card").get_by_role("button",name="Ask AI instead").click()
    page.wait_for_timeout(500)
    assert len(calls)==2
    print("PASS: preloaded personalized and technical answers used zero AI calls; new prompt called once, repeat after reload used stored answer; explicit bypass called AI.")
    browser.close()
