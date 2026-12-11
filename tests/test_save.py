import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        ctx = await b.new_context(viewport={'width':1000,'height':600}); pg = await ctx.new_page(); errs=[]
        pg.on('pageerror', lambda e: errs.append('PAGEERR '+str(e)+(e.stack or '')[:300]))
        await pg.add_init_script("localStorage.setItem('tap_cine','1')")
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(8000)
        await pg.click('#startBtn'); await pg.wait_for_timeout(500); await pg.click('#cGo')
        for i in range(60):
            await pg.wait_for_timeout(500)
            if await pg.evaluate("window.__game.state()")=='play': break
        await pg.evaluate("(()=>{const g=window.__game; g.P.pos.set(-30,1,40); g.setZoom(0.7);})()")
        await pg.wait_for_timeout(6500)
        sv = await pg.evaluate("localStorage.getItem('tap_save_v1')"); print('saved', (sv or '')[:120])
        # death pose
        await pg.evaluate("(()=>{const g=window.__game; g.P.hp=1; g.damagePlayer && g.damagePlayer(50);})()")
        await pg.wait_for_timeout(1500); await pg.screenshot(path='/tmp/shots/death.png')
        await pg.reload(); await pg.wait_for_timeout(8000)
        vis = await pg.evaluate("!document.getElementById('contBtn').classList.contains('hidden')")
        print('continue visible', vis)
        await pg.click('#contBtn')
        for i in range(60):
            await pg.wait_for_timeout(500)
            if await pg.evaluate("window.__game.state()")=='play': break
        print('pos', await pg.evaluate("(()=>{const P=window.__game.P; return [Math.round(P.pos.x),Math.round(P.pos.z)]})()"))
        print(errs[:5]); await b.close()
asyncio.run(main())
