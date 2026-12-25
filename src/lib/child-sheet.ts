import {childFields} from "./child-finance";

const headers=["Ism","Familiya","Guruh","Telefon","Ikkinchi telefon","Qabul YYYY-MM-DD","Badal YYYY-MM","Oylik badal","Chegirma","Eski qarz","Avans"];
const fields=["first_name","last_name","group","phone","second_phone","admitted_on","first_bill","monthly_fee","discount","opening_debt","opening_credit"];

export async function childTemplate(){
  const {Workbook}=await import("exceljs");
  const book=new Workbook(), sheet=book.addWorksheet("Bolalar");
  sheet.addRow(headers);
  sheet.getRow(1).font={bold:true,color:{argb:"FFFFFFFF"}};
  sheet.getRow(1).fill={type:"pattern",pattern:"solid",fgColor:{argb:"FF4338CA"}};
  sheet.columns.forEach(c=>{c.width=23;c.numFmt="@"});
  return book;
}

export async function parseSheet(buffer:ArrayBuffer,groups:string[]) {
  const {Workbook}=await import("exceljs");
  const book=new Workbook();
  await book.xlsx.load(buffer);
  const sheet=book.worksheets[0];
  if(!sheet || sheet.rowCount>201 || headers.some((h,i)=>sheet.getCell(1,i+1).text!==h)) throw Error();
  const rows:Record<string,string>[]=[];
  for(let i=2;i<=sheet.rowCount;i++){
    const row=Object.fromEntries(fields.map((f,j)=>{
      const cell=sheet.getCell(i,j+1);
      if(cell.formula) throw Error();
      return [f,cell.text.trim()];
    }));
    if(!Object.values(row).some(Boolean)) continue;
    const group=groups.find(g=>g.toLowerCase()===row.group.toLowerCase());
    const entry=childFields({...row,group_id:group??""});
    if(typeof entry==="string") return i+"-satr. "+(group?entry:"Guruh nomi topilmadi.");
    rows.push(row);
  }
  return rows.length?rows:"Jadval bo‘sh.";
}
