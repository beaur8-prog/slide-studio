import { test, expect, type Page } from "@playwright/test";

async function start(page: Page) {
  await page.goto("http://127.0.0.1:5190");
  await expect(page.locator(".save-indicator")).toHaveText("저장됨");
}
async function protectedClose(page: Page) {
  return page.evaluate(() => !window.dispatchEvent(new Event("beforeunload", {cancelable:true})));
}

test("hidden slides stay out of output unless included for this job", async ({page}) => {
  await start(page);
  const bytes = await page.evaluate(async () => {
    const {blankDeck,newSlide}=await import("/src/model.ts");
    const d=blankDeck();
    d.slides.push({...newSlide("blank"),hidden:true});
    window.print=()=>((window as any).printed??=[]).push(document.querySelectorAll(".print-slide").length);
    return JSON.stringify(d);
  });
  await page.locator('input[accept*=".pptx"]').setInputFiles({name:"hidden.slide",buffer:Buffer.from(bytes),mimeType:"application/json"});
  await expect(page.locator(".thumbnail-row")).toHaveCount(2);
  for (const include of [false,true,false]) {
    await page.locator(".file-tab").click();
    const check=page.locator(".hidden-output input");
    await expect(check).not.toBeChecked();
    if (include) await check.check();
    await page.getByRole("button",{name:"PDF 내보내기",exact:true}).click();
    await expect(page.locator(".busy-backdrop")).toHaveCount(0);
  }
  await expect.poll(()=>page.evaluate(()=>(window as any).printed)).toEqual([1,2,1]);
});

test("drafts block window close and a deliberate discard releases it", async ({ page })=>{
  await start(page);
  await page.getByRole("button",{name:"삽입",exact:true}).click();
  for (const [kind,field] of [["표","1행 1열"],["차트","차트 제목"]]) {
    await page.getByRole("button",{name:kind,exact:true}).click();
    const input=page.getByRole("textbox",{name:field,exact:true});
    await input.fill("미적용 입력");
    await page.keyboard.press("Escape");
    await expect(input).toHaveValue("미적용 입력");
    expect(await protectedClose(page)).toBe(true);
    await page.getByRole("button",{name:"취소",exact:true}).click();
    await expect(input).toHaveCount(0);
    expect(await protectedClose(page)).toBe(false);
  }
});

test("two series and 24 rows plus document properties survive PPTX round trip", async ({page})=>{
  await start(page);
  const result=await page.evaluate(async()=>{
    const {blankDeck}=await import("/src/model.ts");
    const {importPptx,exportPptx,validateDeck}=await import("/src/io.ts");
    const {parseChartGrid,createEditableChart,readEditableChart}=await import("/src/chart-editing.ts");
    const d=blankDeck();
    d.properties={author:"저자 & 공동",company:"R&D <Studio>",subject:"2026 & 2027"};
    const grid=parseChartGrid("항목\t매출\t이익\n"+Array.from({length:24},(_,i)=>"항목 "+i+"\t"+i+"\t"+(i*3)).join("\n"));
    d.slides[0].elements=[await createEditableChart({...grid,kind:"line",title:"수익",color:"#c04b32",textColor:"#111111",fontFamily:"Arial"},d)];
    const file=await exportPptx(validateDeck(d));
    const {deck}=await importPptx(file);
    const chart=readEditableChart(deck.slides[0].elements[0].chart);
    return {firstLabel:parseChartGrid("항목,1\n기타,2").data[0].label,properties:deck.properties,first:chart?.seriesName,second:chart?.more?.[0].name,last:chart?.more?.[0].values.at(-1)};
  });
  expect(result).toEqual({firstLabel:"항목",properties:{author:"저자 & 공동",company:"R&D <Studio>",subject:"2026 & 2027"},first:"매출",second:"이익",last:69});
});

test("slide copy fits wide content and remaps internal destinations",async({page})=>{
  await start(page);
  const result=await page.evaluate(async()=>{
    const {element,newSlide}=await import("/src/model.ts");
    const {duplicateSlides,fitPastedElements,dropMissingLinks}=await import("/src/slide-operations.ts");
    const one=newSlide("blank"),two=newSlide("blank");
    one.elements=[element("text",{text:"합계",x:1056,y:384,width:192,height:68,hyperlink:{slideId:two.id}})];
    const single=duplicateSlides([one])[0];
    dropMissingLinks(single.elements,new Set([two.id]));
    const copied=duplicateSlides([one,two]);
    const [e]=fitPastedElements(copied[0].elements,{width:1280,height:720},{width:960,height:720});
    return [!!single.elements[0].hyperlink,e.x+e.width,e.y,e.hyperlink?.slideId===copied[1].id,one.elements[0].hyperlink?.slideId===two.id];
  });
  expect(result).toEqual([false,936,378,true,true]);
});

test("PowerPoint shortcuts and recovery status remain distinct from file saves",async({page})=>{
  await page.addInitScript(()=>{window.desktop={platform:"win32",onMenu:()=>()=>{},saveFile:async (p:any)=>{(window as any).saveAs=p.context.saveAs;return null;}} as any;});
  await start(page);
  await page.keyboard.press("Control+m");
  await expect(page.locator(".file-save-state")).toHaveText("PPTX 미저장");
  await expect(page).toHaveTitle(/^\*/);
  await page.keyboard.press("F12");
  await expect.poll(()=>page.evaluate(()=>(window as any).saveAs)).toBe(true);
  await page.locator(".thumbnail-button").last().click();
  for (const [key,index] of [["Home",0],["PageDown",1],["PageUp",0],["End",1]] as const) {
    await page.keyboard.press(key);
    await expect(page.locator(".thumbnail-button").nth(index)).toHaveAttribute("aria-current","true");
  }
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("dialog",{name:"링크 삽입"})).toBeVisible();
});
