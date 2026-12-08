import sharp from "sharp";
import {fileURLToPath} from "node:url";

const dir=fileURLToPath(new URL("./private-preview/",import.meta.url));
for(const [width,display,label] of [[375,375,"mobile-375"],[390,390,"mobile"],[1440,720,"desktop"]]){
  const gap=16, header=50;
  const images=await Promise.all(["A","B"].map(v=>sharp(dir+v+"-"+width+".png").resize({width:display}).png().toBuffer()));
  const height=(await sharp(images[0]).metadata()).height;
  const canvas=display*2+gap*3;
  const captions=Buffer.from(`<svg width="${canvas}" height="${header}" xmlns="http://www.w3.org/2000/svg">
    <g fill="#fff" font-family="Helvetica, sans-serif" font-weight="bold" font-size="16">
    <text x="${gap}" y="33">A   /   THE CLUB JOURNAL</text><text x="${display+gap*2}" y="33">B   /   THE CLUBHOUSE</text></g></svg>`);
  await sharp({create:{width:canvas,height:height+header+gap,channels:3,background:"#14222a"}}).composite([
    {input:captions,top:0,left:0},...images.map((input,i)=>({input,top:header,left:gap+i*(display+gap)}))
  ]).png().toFile(dir+label+"-comparison.png");
}
