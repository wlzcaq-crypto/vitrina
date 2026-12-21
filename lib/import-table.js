// Excel clipboard (TSV) or semicolon-separated text. Parse the entire paste before saving:
// malformed quotes must not create partial leads. A tab outside quotes makes that record TSV.
export function parseLeadTable(input) {
  const text = String(input ?? '').replace(/^\uFEFF/, '');
  const rows = [];
  let start=0, fieldStart=true, quoted=false, tabs=false;
  let marks=[];
  function endRecord(end) {
    const boundaries=tabs ? marks.filter(i=>text[i]==='\t') : marks;
    const cells=[];
    let pos=start;
    for(const i of [...boundaries,end]) {
      let cell=text.slice(pos,i).trim();
      // кавычки снимаем, только если они обрамляют всю ячейку: «"Лев" и "Тигр"» остаётся как есть
      if(/^"(?:[^"]|"")*"$/.test(cell))
        cell=cell.slice(1,-1).replace(/""/g,'"').trim();
      cells.push(cell);
      pos=i+1;
    }
    if(cells.some(Boolean))rows.push(cells);
    tabs=false;marks=[];fieldStart=true;
  }
  for(let i=0;i<text.length;i++) {
    const c=text[i];
    if(quoted){
      if(c==='"' && text[i+1]==='"') i++;
      else if(c==='"') quoted=false;
      continue;
    }
    if(c==='"' && fieldStart){quoted=true;fieldStart=false;continue;}
    if(c==='\t'||c===';'){marks.push(i);if(c==='\t')tabs=true;fieldStart=true;continue;}
    if(c==='\r'||c==='\n'){
      endRecord(i);
      if(c==='\r' && text[i+1]==='\n')i++;
      start=i+1;continue;
    }
    if(c!==' ')fieldStart=false;
  }
  if(quoted)throw new Error('В таблице не закрыты кавычки. Проверьте текст: ни одна строка не импортирована.');
  endRecord(text.length);
  return rows;
}
