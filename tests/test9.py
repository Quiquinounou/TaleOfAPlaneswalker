import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg = await b.new_page(viewport={'width':1280,'height':720}); errs=[]
        pg.on('pageerror', lambda e: errs.append('PAGEERR '+str(e)+(e.stack or '')[:400]))
        pg.on('console', lambda m: errs.append('CONS '+m.text[:200]) if m.type=='error' else None)
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(5000)
        await pg.click('#startBtn')
        for i in range(40):
            await pg.wait_for_timeout(500)
            if await pg.evaluate("window.__game.state()")=='play': break
        await pg.evaluate("(()=>{const g=window.__game; g.P.pos.set(0,1,40);})()")
        await pg.wait_for_timeout(1500)
        await pg.screenshot(path='/tmp/shots/a_hand.png')
        # tornade (rituel)
        await pg.evaluate("(()=>{const g=window.__game; g.mana.R=8; g.setHand(0,'tornade'); g.setHand(1,'devastateur'); })()")
        await pg.mouse.move(640,330); await pg.keyboard.press('Digit1'); await pg.wait_for_timeout(300)
        await pg.screenshot(path='/tmp/shots/b_channel.png')
        await pg.wait_for_timeout(900)
        await pg.screenshot(path='/tmp/shots/c_tornade.png')
        await pg.keyboard.press('Digit2'); await pg.wait_for_timeout(2000)
        await pg.screenshot(path='/tmp/shots/d_dragon.png')
        print(await pg.evaluate("(()=>{const g=window.__game; return {allies:g.allies.map(a=>a.type), mana:JSON.stringify(g.mana)}})()"))
        # link plaine -> choice
        await pg.evaluate("(()=>{const g=window.__game; g.completeLink(g.LANDS[1]); })()")
        await pg.wait_for_timeout(800)
        await pg.screenshot(path='/tmp/shots/e_attune.png')
        await pg.click('#choice .opt >> nth=0'); await pg.wait_for_timeout(600)
        await pg.screenshot(path='/tmp/shots/f_reward.png')
        await pg.click('#choice .pickc >> nth=0'); await pg.wait_for_timeout(1500)
        # white cards
        await pg.evaluate("(()=>{const g=window.__game; g.mana.W=4; g.mana.R=4; g.setHand(0,'herbaliste'); g.setHand(1,'detruire'); g.setHand(2,'charge'); g.setHand(3,'parangon'); g.P.pos.set(-50,1,26);})()")
        await pg.wait_for_timeout(2500)
        for k in ['Digit1','Digit2','Digit3']:
            await pg.keyboard.press(k); await pg.wait_for_timeout(350)
        await pg.screenshot(path='/tmp/shots/g_white.png')
        await pg.evaluate("(()=>{const g=window.__game; g.completeLink(g.LANDS[2]); })()")
        await pg.wait_for_timeout(600)
        await pg.click('#choice .opt >> nth=1'); await pg.wait_for_timeout(500)
        await pg.screenshot(path='/tmp/shots/h_attune2.png')
        await pg.click('#choice .pickc >> nth=1'); await pg.wait_for_timeout(1500)
        await pg.evaluate("(()=>{const g=window.__game; g.mana.U=4; g.mana.R=8; g.mana.W=8; g.setHand(0,'colonie'); g.setHand(1,'impulsion'); g.setHand(2,'renflouage'); g.P.pos.set(44,1,24);})()")
        await pg.wait_for_timeout(2500)
        for k in ['Digit1','Digit2','Digit3']:
            await pg.keyboard.press(k); await pg.wait_for_timeout(350)
        await pg.screenshot(path='/tmp/shots/i_blue.png')
        print(await pg.evaluate("(()=>{const g=window.__game; return {hand:g.hand, allies:g.allies.map(a=>a.type), lands:g.LANDS.map(l=>l.id+':'+l.gives), obj:document.getElementById('objList').innerText}})()"))
        await pg.evaluate("(()=>{const g=window.__game; g.startBoss(); g.P.hp=9999; g.P.maxHp=9999})()")
        await pg.wait_for_timeout(5000)
        print(await pg.evaluate("(()=>{const g=window.__game; return {bossHp:g.boss().maxHp}})()"))
        await pg.screenshot(path='/tmp/shots/j_boss.png')
        print('\n'.join(errs[:8])); await b.close()
asyncio.run(main())
