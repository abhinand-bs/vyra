const $=s=>document.querySelector(s)
const click=c=>{let a=$('[data-act="'+c+'"]');if(!a||a.disabled)throw Error(c+' unavailable');a.click()}
const until=async test=>{for(let i=0;i<150;i++){if(test())return;await wait(80)} throw Error('Timed out '+test+' '+$('#toast').textContent)}
const ok=(v,k)=>{if(!v)throw Error(k)}
await until(()=>$('.scene canvas')&&$('.scene img').style.display==='none')
click('more');click('reset');click('next');click('pick:6');await wait(500);ok($('h1').innerText==='Vela 70','card')
$('[data-tab=engine]').click()
await until(()=>$('#plot svg') && $('.engineStage canvas') && $('[data-stage="2"]:not([hidden])'))
$('[data-stage="2"]').click();ok($('#explain h3').textContent==='Compressor','stage')
$('#scenario').value='baseline';$('#scenario').dispatchEvent(new Event('change'))
await until(()=>$('#cross').textContent==='None in 20 cycles')
$('#limit').value='1';$('#limit').dispatchEvent(new Event('change'))
await until(()=>$('#cross').textContent==='At threshold')
$('#flow').click();ok(!$('#flow').classList.contains('selected'),'flow')
$('#split').value='0';$('#split').dispatchEvent(new Event('input'))
await until(()=>$('[data-stage="2"]').hidden)
$('[data-tab=fleet]').click()
click('registry');click('all');click('batch')
await until(()=>document.querySelectorAll('.timeline button').length===120)
$('[data-tab=ops]').click();ok(document.querySelectorAll('.station').length===6,'stations');click('station:0');click('schedule');ok(document.querySelectorAll('.lane').length===1,'shift')
$('[data-tab=signals]').click();ok(document.querySelectorAll('.groups article').length>0,'findings')
$('[data-tab=research]').click()
await until(()=>$('.barRow'));click('study');await until(()=>document.querySelectorAll('[data-trial]').length===48);document.querySelector('[data-trial]').click();await until(()=>document.querySelector('#testPower')?.value==='40' && document.querySelector('.barRow'));click('zone:2')
await until(()=>$('.barRow'));ok($('.baynav .on').textContent==='Tail section','research tabs')
$('[data-tab=lab]').click();await until(()=>$('.angleList'))
click('new');click('site:-1');click('start');await until(()=>!$('.pending'))
click('view:0');click('scan');await until(()=>!$('.pending'))
click('run');await until(()=>!$('.pending'));ok(document.querySelectorAll('.angleList .used').length===7,'7 captures')
click('evidence');ok($('dialog').textContent.includes('No return'),'negative observations');click('close')
click('new');click('site:1');click('start');await until(()=>!$('.pending'))
for(let i=0;i<4&&!$('[data-act=review]');i++){click('run');await until(()=>!$('.pending'))}
ok($('#results').innerText.includes('Signal at A2'),'signal')
click('review');await until(()=>!$('.pending'))
click('replay');await until(()=>!$('.pending'));click('mode:beam')
await wait(650)
return 'PASS: engine, regression, plane switch, bulk 120, benchmark, empty bay, scan, site A2, agents, review, replay '+$('#results').innerText


