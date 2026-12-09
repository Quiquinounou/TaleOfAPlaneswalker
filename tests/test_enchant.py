import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg = await b.new_page(viewport={'width':1280,'height':720}); errs=[]
        pg.on('pageerror', lambda e: errs.append('PAGEERR '+str(e)+(e.stack or '')[:400]))
        pg.on('response', lambda r: errs.append('404 '+r.url) if r.status==404 else None)
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(5000)
        await pg.click('#startBtn'); await pg.wait_for_timeout(500); await pg.click('#cGo')
        for i in range(60):
            await pg.wait_for_timeout(500)
            if await pg.evaluate("window.__game.state()")=='play': break
        await pg.evaluate("(()=>{const g=window.__game; g.P.pos.set(0,1,40); g.P.hp=g.P.maxHp=9999; g.mana.R=9; g.mana.W=9; g.mana.U=9; g.setHand(0,'arrestation'); g.setHand(1,'guerre'); g.setHand(2,'main'); g.setHand(3,'dephasage');})()")
        await pg.wait_for_timeout(1500); await pg.mouse.move(700,300)
        for k in ['Digit1','Digit3']:
            await pg.keyboard.press(k); await pg.wait_for_timeout(500)
        await pg.screenshot(path='/tmp/shots/o_ench.png')
        await pg.evaluate("(()=>{const g=window.__game; g.mana.R=9; g.mana.U=9;})()")
        await pg.keyboard.press('Digit2'); await pg.wait_for_timeout(400); await pg.keyboard.press('Digit4')
        await pg.wait_for_timeout(6000)
        await pg.screenshot(path='/tmp/shots/p_saga.png')
        await pg.wait_for_timeout(10000)
        await pg.screenshot(path='/tmp/shots/q_saga3.png')
        print(await pg.evaluate("(()=>{const g=window.__game; return {allies:g.allies.map(a=>a.type), jailed:g.enemies.filter(e=>e.jailed).length, alive:g.enemies.filter(e=>e.alive).length}})()"))
        await pg.keyboard.press('Tab'); await pg.wait_for_timeout(500)
        await pg.screenshot(path='/tmp/shots/r_deck.png')
        await pg.click('#deckView .rm >> nth=0'); await pg.wait_for_timeout(300)
        print(await pg.evaluate("document.querySelector('#deckView h2').textContent"))
        await pg.click('#deckClose')
        print('\n'.join(errs[:8])); await b.close()
asyncio.run(main())
