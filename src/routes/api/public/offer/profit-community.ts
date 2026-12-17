// Keyed profit-boost post. POST x-retry-key: PAYOUT_RETRY_KEY (owner can also use /101)
import { createFileRoute } from "@tanstack/react-router";
import { offerKeyOk } from "@/lib/contest-offer";
import { postProfitCommunity } from "@/lib/profit-post.server";
export const Route=createFileRoute("/api/public/offer/profit-community")({server:{handlers:{POST:async({request})=>{
 if(!offerKeyOk(request))return new Response("Unauthorized",{status:401});
 const r=await postProfitCommunity(); return Response.json(r,{status:r.ok?200:502});
}}}});
