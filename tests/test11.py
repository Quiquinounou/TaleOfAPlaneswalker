import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg = await b.new_page(viewport={'width':1280,'height':720}); errs=[]
        pg.on('pageerror', lambda e: errs.append('PAGEERR '+str(e)+(e.stack or '')[:400]))
        pg.on('response', lambda r: errs.append('404 '+r.url) if r.status==404 else None)
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(5000)
        await pg.click('#startBtn'); await pg.wait_for_timeout(800)
        await pg.screenshot(path='/tmp/shots/k_creator.png')
        await pg.click('[data-sex=H]'); await pg.wait_for_timeout(200)
        await pg.click('[data-face="3"]'); await pg.click('[data-spark="#4fb4ff"]'); await pg.wait_for_timeout(500)
        await pg.screenshot(path='/tmp/shots/l_creator2.png')
        await pg.click('#cGo')
        for i in range(40):
            await pg.wait_for_timeout(500)
            if await pg.evaluate("window.__game.state()")=='play': break
        await pg.evaluate("(()=>{const g=window.__game; g.P.pos.set(0,1,40);})()")
        await pg.wait_for_timeout(1500)
        await pg.mouse.move(700,300)
        await pg.keyboard.press('KeyF'); await pg.wait_for_timeout(400)
        await pg.keyboard.press('KeyG'); await pg.wait_for_timeout(300)
        await pg.screenshot(path='/tmp/shots/m_pw.png')
        await pg.evaluate("window.__game.P.loyalty=9")
        await pg.wait_for_timeout(300)
        await pg.keyboard.press('KeyR'); await pg.wait_for_timeout(600)
        await pg.screenshot(path='/tmp/shots/n_ult.png')
        print(await pg.evaluate("window.__game.P.loyalty"))
        print('\n'.join(errs[:8])); await b.close()
asyncio.run(main())
