from playwright.sync_api import sync_playwright
from pathlib import Path
import array,time,os,subprocess,tempfile
# Run against a local app with APP_PASSWORD=test-only-password.
# Requires Playwright, Chromium and ffmpeg with the flite filter.
sample=Path(tempfile.gettempdir())/"copilot-speech-test.raw"
subprocess.run(["ffmpeg","-hide_banner","-loglevel","error","-y","-f","lavfi","-i","flite=text='Tell me about yourself':voice=slt","-ar","16000","-ac","1","-f","f32le",str(sample)],check=True)
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv("CHROME_BIN"),headless=True,args=["--no-sandbox","--disable-dev-shm-usage"]+(["--single-process","--no-zygote"] if os.getenv("CHROME_BIN")=="/tmp/chromium" else []))
    ctx=browser.new_context()
    # No third-party network, proving model assets and inference work from deployed app.
    ctx.route("https://**/*",lambda r:r.abort())
    page=ctx.new_page()
    page.add_init_script("window._workers=[]; const NativeWorker=window.Worker; window.Worker=class extends NativeWorker{constructor(...args){super(...args);window._workers.push(this)}}")
    page.on("pageerror",lambda e: print("PAGE ERROR",e,flush=True))
    page.goto(os.getenv("TEST_URL","http://127.0.0.1:3101/"))
    page.locator("#app-password").fill("test-only-password")
    page.get_by_role("button",name="Sign in").click()
    page.locator("#speech-engine").wait_for()
    page.get_by_role("button",name="Prepare local AI",exact=True).click()
    start=time.time()
    page.get_by_role("button",name="Local AI ready",exact=True).wait_for(timeout=45000)
    print("BUNDLED LOCAL WHISPER PREPARED",round(time.time()-start,2),flush=True)
    samples=array.array("f");samples.frombytes(sample.read_bytes())
    out=page.evaluate("""samples=>new Promise((resolve,reject)=>{const w=window._workers[0];const timeout=setTimeout(()=>reject(Error('timed out')),35000);const cb=e=>{if(e.data.id!==10000)return;clearTimeout(timeout);w.removeEventListener('message',cb);resolve(e.data)};w.addEventListener('message',cb);const a=new Float32Array(samples);w.postMessage({id:10000,type:'transcribe',samples:a},[a.buffer]);})""",samples.tolist())
    print("BUNDLED WHISPER RESULT",out,flush=True)
    assert out["type"]=="result" and "yourself" in out["text"].lower(),out
    browser.close()
