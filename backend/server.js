const express=require("express");
const app=express();
app.use((req,res,next)=>{
  const origin=req.headers.origin;
  const allowed="https://pyaytheinkyaw000-boop.github.io";
  if(origin===allowed){
    res.setHeader("Access-Control-Allow-Origin",allowed);
    res.setHeader("Vary","Origin");
    res.setHeader("Access-Control-Allow-Methods","GET,POST,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers","Content-Type");
  }
  if(req.method==="OPTIONS") return res.sendStatus(204);
  next();
});
app.use(express.json({limit:"20kb"}));
app.post("/api/chat",async(req,res)=>{
  try {
    const key=process.env.GEMINI_API_KEY;
    if(!key) {
      console.error("Gemini configuration error: GEMINI_API_KEY is missing");
      return res.status(503).json({error:"AI service is not configured yet."});
    }
    const message=String(req.body.message||"").slice(0,5000);
    if(!message.trim()) return res.status(400).json({error:"Message required"});
    const mode=["chat","writer","translate","summary"].includes(req.body.mode)?req.body.mode:"chat";
    const instruction={
      chat:"You are Pyay AI, a safe and helpful multilingual assistant. Reply in the language the user uses.",
      writer:"You are Pyay AI Writer. Help create original, clear writing.",
      translate:"You are Pyay AI Translator. Translate faithfully; ask for a target language if unclear.",
      summary:"You are Pyay AI. Summarize accurately without adding facts."
    }[mode];
    const upstream=await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key="+encodeURIComponent(key),{
      method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({systemInstruction:{parts:[{text:instruction}]},contents:[{parts:[{text:message}]}]})
    });
    const data=await upstream.json().catch(()=>({}));
    if(!upstream.ok) {
      console.error("Gemini API request failed",{
        httpStatus:upstream.status,
        providerStatus:data.error?.status||"unknown",
        providerCode:data.error?.code||upstream.status,
        providerMessage:data.error?.message||"No provider error message"
      });
      return res.status(upstream.status===401||upstream.status===403?503:502).json({
        error:upstream.status===401||upstream.status===403
          ?"AI API key ကို စစ်ဆေးရန်လိုအပ်ပါသည်။"
          :upstream.status===429
            ?"AI ဝန်ဆောင်မှု ယာယီကန့်သတ်ထားပါသည်။ ခဏစောင့်ပြီး ထပ်စမ်းပါ။"
            :"AI Provider မှ တုံ့ပြန်မှုမရပါ။ Render Logs ကို စစ်ဆေးပါ။"
      });
    }
    const reply=data.candidates?.[0]?.content?.parts?.map(p=>p.text||"").join("")||"No response.";
    res.json({reply});
  } catch(e) {
    console.error("Pyay AI server error:",e?.message||"Unknown error");
    res.status(500).json({error:"Server error."});
  }
});
app.get("/health",(req,res)=>res.json({ok:true,service:"Pyay AI backend"}));
app.listen(process.env.PORT||3000);
