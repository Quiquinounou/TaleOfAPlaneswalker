import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg = await b.new_page(viewport={'width':1100,'height':650}); errs=[]
        pg.on('pageerror', lambda e: errs.append('PAGEERR '+str(e)+(e.stack or '')[:300]))
        pg.on('response', lambda r: errs.append('%d %s'%(r.status,r.url)) if r.status>=400 else None)
        await pg.add_init_script("localStorage.setItem('tap_cine','1'); localStorage.setItem('tap_hero', JSON.stringify({name:'Corvin',sex:'H',face:1,spark:'#ffd98a'}))")
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(7000)
        await pg.click('#startBtn'); await pg.wait_for_timeout(500); await pg.click('#cGo')
        for i in range(60):
            await pg.wait_for_timeout(500)
            if await pg.evaluate("window.__game.state()")=='play': break
        await pg.screenshot(path='/tmp/shots/a1_start.png')
        await pg.evaluate("window.__game.P.pos.set(4,1,52)"); await pg.wait_for_timeout(1500)
        await pg.screenshot(path='/tmp/shots/a1_danitha.png')
        async def adv(n):
            for i in range(n):
                await pg.keyboard.press('Space'); await pg.wait_for_timeout(120); await pg.keyboard.press('Space'); await pg.wait_for_timeout(150)
        await adv(6); print('Q', await pg.evaluate("window.__game.q()"))
        await pg.evaluate("window.__game.P.pos.set(-13,1,58)"); await pg.wait_for_timeout(1500)
        await pg.keyboard.press('Space'); await pg.wait_for_timeout(400)
        await pg.screenshot(path='/tmp/shots/a1_jaya.png')
        await adv(6); print('Q', await pg.evaluate("window.__game.q()"))
        await pg.evaluate("(()=>{const g=window.__game; g.enemies.filter(e=>e.camp==='t').forEach(e=>g.damageEnemy(e,999));})()"); await pg.wait_for_timeout(1500)
        print('Q', await pg.evaluate("window.__game.q()"))
        await pg.evaluate("window.__game.P.pos.set(-13,1,58)"); await pg.wait_for_timeout(1500); await adv(4)
        await pg.evaluate("window.__game.P.pos.set(4,1,52)"); await pg.wait_for_timeout(1500); await adv(5)
        print('Q', await pg.evaluate("window.__game.q()"))
        await pg.screenshot(path='/tmp/shots/a1_after.png')
        print(errs[:8]); await b.close()
asyncio.run(main())
