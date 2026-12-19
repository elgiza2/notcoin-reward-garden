// Profit-boost community post. Owner /101 button or keyed endpoint.
import { plainButton, tgButton } from "./tg-buttons";
const CAPTION=["<b>BOOST YOUR NOT EARNINGS</b>","","<b>Buy figures and complete sets to multiply your mining.</b>","","<b>Open boxes, complete tasks and invite friends to earn even more.</b>","","<b>Withdrawals up to 360 NOT (0.05 GRAM) are automatic.</b>"].join("\n");
export async function postProfitCommunity() {
 const token=process.env["NRG_BOT_TOKEN"]?.trim(); if(!token) return {ok:false,channel:process.env["COMMUNITY_CHANNEL_ID"]||"@adeyiio",messageId:null,error:"token missing"};
 const channel=process.env["COMMUNITY_CHANNEL_ID"]||"@adeyiio"; const button=tgButton("[Open FIGGO #g]",{url:"https://t.me/micaxabot?startapp=home"});
 const send=async(markup:unknown)=>{const r=await fetch(`https://api.telegram.org/bot${token}/sendPhoto`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:channel,photo:"https://notcoin-reward-garden.lovable.app/shop-offer.jpg",caption:CAPTION,parse_mode:"HTML",reply_markup:markup}),signal:AbortSignal.timeout(20000)});const j=await r.json().catch(()=>({})) as any;return{ok:r.ok&&!!j.ok,messageId:j.result?.message_id??null,error:j.description??null};};
 let r=await send({inline_keyboard:[[button]]}); if(!r.ok)r=await send({inline_keyboard:[[plainButton(button)]]});
 return {channel,...r};
}
