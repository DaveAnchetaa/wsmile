import 'dotenv/config';
const USER_TOKEN = process.env.USER_TOKEN;
const PAGE_ID = process.env.PAGE_ID;
const base = "https://graph.facebook.com/v25.0";

// Get Facebook Pages
const accounts = await (
  await fetch(`${base}/me/accounts?access_token=${USER_TOKEN}`)
).json();

if (accounts.error) {
  throw new Error(JSON.stringify(accounts.error));
}

const page = accounts.data?.find((p) => p.id === PAGE_ID);

if (!page) {
  throw new Error("Page not found");
}

// Public image URL
const imageUrl = "https://scontent.fmnl17-8.fna.fbcdn.net/v/t39.30808-1/395176142_122097359690090663_1056773727201954995_n.jpg?stp=dst-jpg_tt6&cstp=mx960x960&ctp=s200x200&_nc_cat=109&_nc_map=urlgen_bucketless&ccb=1-7&_nc_sid=2d3e12&_nc_eui2=AeH80ud_oc18P-Z1qbzQqV_Sh00M9qtzCsWHTQz2q3MKxR2sWOtYtTGLqOMoBA8I0u6jY89FFFkO6SqvE6GSuyNQ&_nc_ohc=IpCdWFGVKC8Q7kNvwENubHM&_nc_oc=AdrDKVRut5GKlSdxW0bkP8Y7WfGDGSpvPD4xYB2SzggkasgTk5gfgqlgEOI8Z9eSzFs&_nc_zt=24&_nc_ht=scontent.fmnl17-8.fna&_nc_gid=Nd6fgX5Bxw2U6IqTsDkxFQ&_nc_ss=7b3a8&oh=00_AQXZAPKexkmX2c_83SaJzKLKcXRZ9RYNcXeg2ZW07UcYFQ&oe=6B175820";

const res = await fetch(`${base}/${PAGE_ID}/photos`, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    url: imageUrl,
    caption: "Hello! This is my new Facebook Page post. Dec 4, 2026",
    published: true,
    access_token: page.access_token,
  }),
});

const result = await res.json();

if (result.error) {
  throw new Error(JSON.stringify(result.error));
}

console.log("Posted:", result);