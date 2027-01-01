import { API_URL, apiFetch } from "../api";

export async function request(path, body, timeout = 12000) {
  const response = await apiFetch(API_URL + path, {
    signal: AbortSignal.timeout(timeout),
    ...(body && { method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify(body) })
  });
  if (!response.ok) throw new Error("Service unavailable");
  return response.json();
}

const encode = encodeURIComponent;
function source(kind, term) {
  const search = {query: term, limit: 5};
  switch (kind) {
    case "Web leads":
      return ["Serper", "/produck/serper/search", search, null];
    case "Studies":
      return ["OpenAlex","/produck/openalex/search",search,
        "https://api.openalex.org/works?per_page=5&search="+encode(term)];
    case "Discussions": {
      const id = term.match(/^(?:https:\/\/news\.ycombinator\.com\/item\?id=)?([1-9]\d{0,8})$/)?.[1];
      if (!id) throw new Error("Enter a Hacker News item link or numeric ID.");
      return ["Hacker News","/produck/hackernews/items/"+id,null,
        "https://hacker-news.firebaseio.com/v0/item/"+id+".json"];
    }
    case "Papers":
      return ["Crossref", "/produck/crossref/search", search,
        "https://api.crossref.org/works?rows=5&query=" + encode(term)];
    case "Background":
      return ["Wikipedia", "/produck/wikipedia/summary", {title:term},
        "https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrnamespace=0&gsrlimit=3&prop=extracts&exintro=1&explaintext=1&exchars=450&format=json&origin=*&gsrsearch=" + encode(term)];
    case "Code": {
      const repo = term.replace(/^https:\/\/github\.com\//i,"").replace(/\/$/,"").replace(/\.git$/i,"");
      if (repo.split("/").length !== 2 || repo.split("/").some(s => !/^[\w.-]{1,100}$/.test(s) || /^\.+$/.test(s)))
        throw new Error("Enter a repository like facebook/react or its GitHub URL.");
      return ["GitHub", "/produck/github/repositories/" + repo, null, "https://api.github.com/repos/" + repo];
    }
    case "Markets": {
      const key = term.toLowerCase().replace(/^\$/,"");
      const id = new Map([["btc","bitcoin"],["eth","ethereum"],["sol","solana"]]).get(key) || key;
      if (!/^[a-z0-9-]{1,80}$/.test(id)) throw new Error("Enter a coin ID like bitcoin.");
      return ["CoinGecko", "/produck/coingecko/coins/" + id, null,
        "https://api.coingecko.com/api/v3/coins/" + id + "?localization=false&tickers=false&community_data=false&developer_data=false&sparkline=false"];
    }
    default:
      return ["Exa", "/produck/exa/search", search, null];
  }
}

function format(name, data) {
  let rows;
  if (name === "OpenAlex") {
    rows=data.works || data.results?.map(p=>({title:p.title,url:p.doi||p.id,snippet:p.publication_year})) || [];
  } else if(name==="Hacker News" && data.id && !data.dead && !data.deleted) {
    rows=[{title:data.title||"Discussion "+data.id,url:"https://news.ycombinator.com/item?id="+data.id,
      snippet:[data.by,(data.score??0)+" points",(data.descendants??0)+" comments"].join(" · ")}];
  } else if (name === "GitHub") {
    rows = [{title:data.full_name, url:data.html_url, snippet:[data.description, data.default_branch && "Branch · " + data.default_branch, data.archived && "Archived"].filter(Boolean).join(" · ")}];
  } else if (name === "CoinGecko") {
    const price = data.usd_price ?? data.market_data?.current_price?.usd;
    rows = [{title:data.name, url:"https://www.coingecko.com/en/coins/" + encode(data.id),
      snippet:[data.symbol?.toUpperCase(), typeof price === "number" && price.toLocaleString("en-US",{style:"currency",currency:"USD",maximumSignificantDigits:8}), data.last_updated].filter(Boolean).join(" · ")}];
  } else if (name === "Wikipedia") {
    rows = data.query ? Object.values(data.query.pages || {}).sort((a,b)=>a.index-b.index).map(p=>({
      title:p.title, snippet:p.extract, url:"https://en.wikipedia.org/wiki/" + encode(p.title.replaceAll(" ","_"))
    })) : [{title:data.title,url:data.url,snippet:data.summary}];
  } else if (name === "Crossref") {
    rows = (data.works || data.message?.items || []).map(p=>({
      title:Array.isArray(p.title) ? p.title[0] : p.title, url:p.url || (p.DOI && "https://doi.org/" + p.DOI),
      snippet:[p.year || p.published?.["date-parts"]?.[0]?.[0], p.type, p.doi || p.DOI].filter(Boolean).join(" · ")
    }));
  } else rows = data.results || [];
  return rows.filter(r=>{
    try {
      const url = new URL(r.url);
      return typeof r.title === "string" && r.title.trim() && url.protocol === "https:" && !url.username && !url.password;
    } catch { return false; }
  }).slice(0,5).map(r=>({title:r.title.slice(0,300),url:r.url,snippet:String(r.snippet || "").slice(0,450)}));
}

export async function lookup(kind, term, direct) {
  if (term.length < 3 || term.length > 300) throw new Error("Use 3 to 300 characters.");
  const [name,path,body,url] = source(kind,term);
  try {
    const rows = format(name,await request("/v1"+path,body,8500));
    if (rows.length) return {via:"Produck / "+name,rows};
  } catch { /* Only retry read-only discovery. */ }
  if (name==="CoinGecko") {
    try {
      const quote = await request("/v1"+path.replace("/coins/","/price/"),null,9000);
      const rows = format(name,quote);
      if (rows.length) return {via:"Produck / CoinGecko · spot price",rows};
    } catch { /* Fall through to the selected public lookup. */ }
  }
  if (name==="Crossref") {
    try {
      const papers = await request("/v1/produck/openalex/search",body,10000);
      const rows = format("Crossref",papers);
      if (rows.length) return {via:"Produck / OpenAlex · alternative to Crossref",rows};
    } catch { /* Direct Crossref remains optional. */ }
  }
  if (!url) {
    try {
      const data = await request("/v1/find", body);
      return {via:name+" unavailable · " + (data.provider || "Web search"),rows:format("Web",data)};
    } catch { throw new Error("Web discovery is unavailable. Try Papers or Background."); }
  }
  if (direct) {
    try {
      const response = await fetch(url,{credentials:"omit",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(9000)});
      if (response.ok) return {via:name+" · direct fallback", rows:format(name,await response.json())};
    } catch { /* Show a recoverable message without raw upstream errors. */ }
  }
  throw new Error(name+" returned no usable results. Check the input or try another source.");
}
