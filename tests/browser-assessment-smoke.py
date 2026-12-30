"""Run the built app with APP_PASSWORD=test-only-password. OCR uses a synthetic locally created screenshot."""
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw, ImageFont
import os, tempfile
base=os.getenv("TEST_URL","http://127.0.0.1:3110/")
with tempfile.TemporaryDirectory() as temp:
    img=Image.new("RGB",(1100,260),"white")
    ImageDraw.Draw(img).text((40,75),"How does HashMap work?",font=ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",48),fill="black")
    pic=temp+"/question.png"
    img.save(pic)
    with sync_playwright() as p:
        chrome=os.getenv("CHROME_BIN")
        args=["--no-sandbox","--disable-dev-shm-usage"]
        if chrome=="/tmp/chromium":args+=["--single-process","--no-zygote"]
        browser=p.chromium.launch(executable_path=chrome,headless=True,args=args)
        ctx=browser.new_context()
        ctx.route("https://**/*",lambda r:r.abort())
        assert ctx.request.post(base+"api/assessment",data={"question":"test","permission":True}).status==401
        page=ctx.new_page()
        page.on("pageerror",lambda e:print("PAGE ERROR",e,flush=True))
        calls=[]
        def mock(route):
            calls.append(route.request.post_data_json)
            route.fulfill(json={"answer":"Mock explanation: verify your hash function."})
        page.route("**/api/assessment",mock)
        page.goto(base)
        page.locator("#app-password").fill("test-only-password")
        page.get_by_role("button",name="Sign in").click()
        page.get_by_role("button",name="Assessment studio").click()
        page.get_by_role("heading",name="Assessment studio").wait_for()
        page.get_by_role("button",name="Start timed round").click()
        page.locator(".assessment-options button").first.click()
        page.once("dialog",lambda d:d.accept())
        page.get_by_role("button",name="Finish round").click()
        page.get_by_role("heading",name="Round complete").wait_for()
        assert page.locator(".assessment-score").count()==1
        assert len(calls)==0
        page.get_by_role("button",name="Coding playground").click()
        page.get_by_label("Practice code").fill("function solve(nums) { return nums.filter(x => x%2===0).reduce((a,x)=>a+x,0); }")
        page.get_by_role("button",name="Run tests").click()
        page.get_by_text("4 / 4 passed",exact=False).wait_for(timeout=15000)
        print("PASS: timed round and real JS execution",flush=True)
        page.get_by_role("button",name="Authorized reference").click()
        assert page.get_by_role("button",name="Share assessment tab").is_disabled()
        page.get_by_label("I have permission",exact=False).check()
        page.get_by_label("Read local screenshot").set_input_files(pic)
        page.wait_for_function("document.querySelector('#reference-text').value.toLowerCase().includes('hashmap')",timeout=90000)
        page.get_by_role("button",name="Search local bank").click()
        page.get_by_text("How does HashMap work · Exact wording",exact=False).wait_for()
        assert len(calls)==0
        print("PASS: real local OCR, exact bank search and zero cloud calls",flush=True)
        page.get_by_role("button",name="Request AI explanation").click()
        page.get_by_text("Mock explanation: verify your hash function.").wait_for()
        assert len(calls)==1
        page.get_by_role("button",name="Save draft locally").click()
        page.get_by_label("I have permission",exact=False).uncheck()
        assert page.locator("#reference-text").input_value()==""
        page.get_by_role("button",name="Back to copilot").click()
        page.get_by_text("Interview knowledge bank",exact=True).wait_for()
        print("PASS: optional mocked cloud, permission revocation, existing copilot",flush=True)
        browser.close()
