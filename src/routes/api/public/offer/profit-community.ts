// Keyed profit-boost post to FIGGO community. POST x-retry-key: PAYOUT_RETRY_KEY
import { createFileRoute } from "@tanstack/react-router";
import { plainButton, tgButton } from "@/lib/tg-buttons";
import { offerKeyOk } from "@/lib/contest-offer";
const CAPTION=["<b>BOOST YOUR NOT EARNINGS</b>","","<b>Buy figures and complete sets to multiply your mining.</b>","","<b>Open boxes, complete tasks and invite friends to earn even more.</b>","","<b>Withdrawals under 20 NOT are automatic.</b>"].join("\n");
export const Route=createFileRoute("/api/public/offer/profit-community")({server:{handlers:{POST:async({request})=>{
 if(!offerKeyOk(request))return new Response("Unauthorized",{status:401});
 const token=process.env["NRG_BOT_TOKEN"]?.trim(); if(!token)return Response.json({ok:false,error:"token missing"},{status:500});
 const chat=process.env["COMMUNITY_CHANNEL_ID"]||"@adeyiio"; const origin=new URL(request.url).origin;
 const button=tgButton("[Open FIGGO #g]",{url:"https://t.me/micaxabot?startapp=home"});
 const send=async(markup:unknown)=>{const r=await fetch(`https://api.telegram.org/bot${token}/sendPhoto`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:chat,photo:`${origin}/shop-offer.jpg`,caption:CAPTION,parse_mode:"HTML",reply_markup:markup}),signal:AbortSignal.timeout(20000)});const j=await r.json().catch(()=>({})) as any;return{ok:r.ok&&!!j.ok,messageId:j.result?.message_id??null,error:j.description??null};};
 let r=await send({inline_keyboard:[[button]]}); if(!r.ok)r=await send({inline_keyboard:[[plainButton(button)]]});
 return Response.json({channel:chat,...r});
}}}});
