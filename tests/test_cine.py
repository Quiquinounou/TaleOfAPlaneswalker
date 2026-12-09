import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg = await b.new_page(viewport={'width':1280,'height':720}); errs=[]
        pg.on('pageerror', lambda e: errs.append('PAGEERR '+str(e)))
        pg.on('response', lambda r: errs.append('404 '+r.url) if r.status==404 else None)
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(5000)
        await pg.click('#startBtn'); await pg.wait_for_timeout(500); await pg.click('#cGo')
        for i,t in enumerate([4, 8, 16, 24, 31, 37, 42]):
            await pg.wait_for_timeout((t - ([0,4,8,16,24,31,37][i]))*1000)
            await pg.screenshot(path=f'/tmp/shots/cine_{i}.png')
        await pg.wait_for_timeout(6000)
        print(await pg.evaluate("window.__game.state()"))
        await pg.screenshot(path='/tmp/shots/cine_end.png')
        print(errs[:5]); await b.close()
asyncio.run(main())
