export type DateTimeFields = { date: string; time: string };

export function dateInput(value: string) {
  return new Date(Date.parse(value) + 7 * 3600000).toISOString().slice(0,16);
}

export function parseBangkok(raw: string) {
  if (!/^20\d{2}-\d\d-\d\dT\d\d:\d\d$/.test(raw)) return null;
  const date = raw + ":00+07:00";
  return Number.isFinite(Date.parse(date)) && dateInput(date) === raw ? date : null;
}

export function displayDate(iso: string, en: boolean) {
  const [year,month,day]=iso.split("-");
  return day+"/"+month+"/"+(Number(year)+(en ? 0 : 543));
}

export function dateTimeFields(value:string | null | undefined, en:boolean): DateTimeFields {
  if (!value) return {date:"",time:""};
  const [date,time]=dateInput(value).split("T");
  return {date:displayDate(date,en),time};
}

export function isoDate(text:string, en:boolean) {
  const match=/^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (!match) return null;
  const iso=(Number(match[3])-(en ? 0 : 543))+"-"+match[2]+"-"+match[1];
  return parseBangkok(iso+"T00:00") ? iso : null;
}

export function localMinute({date,time}:DateTimeFields, en:boolean) {
  const iso=isoDate(date,en);
  if (!iso || !parseBangkok(iso+"T"+time)) return null;
  return iso+"T"+time;
}

// Numeric mobile keyboards need neither slash nor colon keys.
export function dateDigits(text:string) {
  return text.replace(/^(\d{2})(\d{2})(\d{4})$/, "$1/$2/$3");
}

export function timeDigits(text:string) {
  return text.replace(/^(\d{2})\.?(\d{2})$/, "$1:$2");
}
