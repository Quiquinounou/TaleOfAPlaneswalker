import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg = await b.new_page(viewport={'width':1280,'height':720}); errs=[]
        pg.on('pageerror', lambda e: errs.append('PAGEERR '+str(e)+(e.stack or '')[:300]))
        pg.on('console', lambda m: errs.append('CONS '+m.text[:200]) if m.type in ('error','warning') else None)
        await pg.add_init_script("localStorage.setItem('tap_cine','1')")
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(8000)
        await pg.click('#startBtn'); await pg.wait_for_timeout(500); await pg.click('#cGo')
        for i in range(60):
            await pg.wait_for_timeout(500)
            if await pg.evaluate("window.__game.state()")=='play': break
        await pg.evaluate("(()=>{const g=window.__game; g.P.pos.set(0,1,40); g.P.hp=g.P.maxHp=9999;})()")
        await pg.wait_for_timeout(1200)
        await pg.screenshot(path='/tmp/shots/s_idle.png')
        await pg.keyboard.down('KeyW'); await pg.wait_for_timeout(900)
        await pg.screenshot(path='/tmp/shots/s_walk.png')
        await pg.keyboard.up('KeyW')
        await pg.mouse.move(640,250); await pg.mouse.down(); await pg.wait_for_timeout(400)
        await pg.screenshot(path='/tmp/shots/s_cast.png'); await pg.mouse.up()
        await pg.evaluate("(()=>{const g=window.__game; g.P.pos.set(-58,1,14);})()")
        await pg.wait_for_timeout(2500)
        await pg.screenshot(path='/tmp/shots/s_prech.png')
        await pg.evaluate("(()=>{const g=window.__game; g.startBoss();})()")
        await pg.wait_for_timeout(6000)
        await pg.screenshot(path='/tmp/shots/s_boss.png')
        await pg.wait_for_timeout(3000)
        await pg.screenshot(path='/tmp/shots/s_boss2.png')
        print('\n'.join(errs[:10])); await b.close()
asyncio.run(main())
