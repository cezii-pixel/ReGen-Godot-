const API="https://api.regen-engine.workers.dev";
const COMMUNITY="https://unity.regen-engine.workers.dev";
async function request(url,options={}) {
 const response=await fetch(url,{...options,signal:AbortSignal.timeout(65000)});
 const text=await response.text();
 let data;try{data=JSON.parse(text);}catch{throw new Error(url+" returned non-JSON ("+response.status+"): "+text.slice(0,180));}
 if(!response.ok)throw new Error(url+" returned "+response.status+": "+JSON.stringify(data));
 return data;
}
const website=await fetch(API+"/");
const websiteHtml=await website.text();
if(!website.ok||!websiteHtml.includes("Developer access")||!websiteHtml.includes("PUBLIC MCP SERVER"))throw new Error("API developer portal page is missing its key/MCP controls");
const health=await request(API+"/healthz");
if(health.status!=="ok")throw new Error("API health is not ok");
const models=await request(API+"/v1/models");
if(!models.data?.some(model=>model.id==="regen-ziyu-free"))throw new Error("Free Ziyu model is missing");
const key=await request(API+"/v1/keys",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({label:"GitHub Actions smoke"})});
if(!key.key?.startsWith("rg_live_"))throw new Error("API key issuance failed");
const auth={authorization:"Bearer "+key.key,"content-type":"application/json"};
let names=[];
try {
 const initialized=await request(API+"/mcp",{method:"POST",headers:auth,body:JSON.stringify({jsonrpc:"2.0",id:1,method:"initialize",params:{protocolVersion:"2025-03-26",capabilities:{},clientInfo:{name:"regen-ci",version:"1.0"}}})});
 if(initialized.result?.serverInfo?.name!=="regen-public-api")throw new Error("MCP initialization failed");
 const tools=await request(API+"/mcp",{method:"POST",headers:auth,body:JSON.stringify({jsonrpc:"2.0",id:2,method:"tools/list"})});
 names=tools.result?.tools?.map(tool=>tool.name)||[];
 for(const name of ["regen_store_search","regen_store_get_asset","ziyu_chat"])if(!names.includes(name))throw new Error("Missing MCP tool "+name);
 const chat=await request(API+"/v1/chat/completions",{method:"POST",headers:auth,body:JSON.stringify({model:"regen-ziyu-free",messages:[{role:"user",content:"Reply with exactly: ReGen API online."}]})});
 if(!chat.choices?.[0]?.message?.content)throw new Error("Ziyu API returned no answer");
 if(!chat.quota?.daily_limit||chat.quota.daily_used<1)throw new Error("API key quota accounting failed");
} finally {
 await request(API+"/v1/keys/revoke",{method:"POST",headers:auth,body:"{}"});
}
const communityPage=await fetch(COMMUNITY+"/");
const communityHtml=await communityPage.text();
if(!communityPage.ok||!communityHtml.includes("ReGen Community")||!communityHtml.includes("Ask Ziyu"))throw new Error("Community website page or Ziyu control is missing");
const communityHealth=await request(COMMUNITY+"/healthz");
if(communityHealth.status!=="ok")throw new Error("Community health is not ok");
const topics=await request(COMMUNITY+"/api/topics");
if(!Array.isArray(topics)||topics.length<6)throw new Error("Community topics are incomplete");
const postsResponse=await request(COMMUNITY+"/api/posts");
const posts=Array.isArray(postsResponse)?postsResponse:postsResponse.posts;
if(!Array.isArray(posts)||!posts.some(post=>post.slug==="welcome-to-regen-community"))throw new Error("Community welcome post is missing");
const communityChatResponse=await fetch(COMMUNITY+"/api/ziyu/chat",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({messages:[{role:"user",content:"Balas singkat: Ziyu Community aktif."}]})});
const communityChat=await communityChatResponse.json();
if(communityChatResponse.status!==401||communityChat.error!=="Sign in to continue.")throw new Error("Community Ziyu did not enforce member authentication");
console.log(JSON.stringify({api:"ok",keyIssuance:"ok",mcpTools:names,ziyu:"ok",community:"ok",communityTopics:topics.length,communityPosts:posts.length,communityZiyu:"auth-protected"},null,2));
