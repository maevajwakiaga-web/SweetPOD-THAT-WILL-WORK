// ════════════════════════════════════════
//  SweetPod — Supabase client (db.js)
//  Imported by index.html, pods.html, profile.html
// ════════════════════════════════════════

const SUPABASE_URL  = "https://eitaagskcpjusuorljga.supabase.co";
const SUPABASE_ANON = "sb_publishable_9g490BtEwflDAfqKVzbN0w_-kENLO4i";

// Tiny fetch wrapper — returns { data, error }
async function sb(method, table, opts = {}) {
  const { match, body, select, order, limit, single } = opts;
  let url = `${SUPABASE_URL}/rest/v1/${table}`;
  const params = new URLSearchParams();
  if (select) params.set("select", select);
  if (order)  params.set("order",  order);
  if (limit)  params.set("limit",  String(limit));
  if (match)  Object.entries(match).forEach(([k, v]) => params.set(k, `eq.${v}`));
  if ([...params].length) url += "?" + params.toString();

  const headers = {
    "apikey":        SUPABASE_ANON,
    "Authorization": "Bearer " + SUPABASE_ANON,
    "Content-Type":  "application/json",
    "Prefer":        single ? "return=representation" : "return=representation",
  };
  if (method === "GET")    headers["Accept"] = single ? "application/vnd.pgrst.object+json" : "application/json";

  try {
    const res = await fetch(url, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      return { data: null, error: err.message || res.statusText };
    }
    const text = await res.text();
    const data = text ? JSON.parse(text) : null;
    return { data, error: null };
  } catch (e) {
    return { data: null, error: e.message };
  }
}

// ── PROFILES ──
async function dbSaveProfile({ username, display, avatar }) {
  return sb("POST", "profiles", {
    body: { username, display, avatar },
    select: "*",
  }).then(async r => {
    // upsert: if conflict (username exists) update instead
    if (r.error && r.error.includes && r.error.includes("duplicate")) {
      return sb("PATCH", "profiles", { match: { username }, body: { display, avatar } });
    }
    return r;
  });
}

async function dbUpsertProfile({ username, display, avatar }) {
  const url = `${SUPABASE_URL}/rest/v1/profiles`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "apikey": SUPABASE_ANON,
      "Authorization": "Bearer " + SUPABASE_ANON,
      "Content-Type": "application/json",
      "Prefer": "resolution=merge-duplicates,return=representation",
    },
    body: JSON.stringify({ username, display, avatar }),
  });
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

async function dbGetAllProfiles() {
  try {
    const url = `${SUPABASE_URL}/rest/v1/profiles?select=username,display,avatar&order=created_at.desc`;
    const res = await fetch(url, {
      headers: { "apikey": SUPABASE_ANON, "Authorization": "Bearer " + SUPABASE_ANON }
    });
    if (!res.ok) return [];
    return await res.json();
  } catch(e) { return []; }
}

async function dbSearchProfiles(q) {
  try {
    const lower = q.toLowerCase();
    // Use Supabase ilike for server-side search on both fields
    const url = `${SUPABASE_URL}/rest/v1/profiles?select=username,display,avatar&or=(username.ilike.*${encodeURIComponent(lower)}*,display.ilike.*${encodeURIComponent(lower)}*)&order=created_at.desc`;
    const res = await fetch(url, {
      headers: { "apikey": SUPABASE_ANON, "Authorization": "Bearer " + SUPABASE_ANON }
    });
    if (!res.ok) return [];
    return await res.json();
  } catch(e) { return []; }
}

// ── LOOPS ──
async function dbGetAllLoops() {
  try {
    const url = `${SUPABASE_URL}/rest/v1/loops?select=*&order=created_at.desc`;
    const res = await fetch(url, {
      headers: { "apikey": SUPABASE_ANON, "Authorization": "Bearer " + SUPABASE_ANON }
    });
    if (!res.ok) return [];
    const data = await res.json();
    return data.map(normaliseLoop);
  } catch(e) { return []; }
}

async function dbGetMyLoops(username) {
  try {
    const url = `${SUPABASE_URL}/rest/v1/loops?username=eq.${encodeURIComponent(username)}&select=*&order=created_at.desc`;
    const res = await fetch(url, {
      headers: { "apikey": SUPABASE_ANON, "Authorization": "Bearer " + SUPABASE_ANON }
    });
    if (!res.ok) return [];
    const data = await res.json();
    return data.map(normaliseLoop);
  } catch(e) { return []; }
}

async function dbCreateLoop(loop) {
  const url = `${SUPABASE_URL}/rest/v1/loops`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "apikey": SUPABASE_ANON,
      "Authorization": "Bearer " + SUPABASE_ANON,
      "Content-Type": "application/json",
      "Prefer": "return=representation",
    },
    body: JSON.stringify({
      id:       loop.id,
      name:     loop.name,
      bio:      loop.bio,
      category: loop.category,
      gradient: loop.gradient,
      podcasts: loop.podcasts,
      username: loop.username,
      display:  loop.display,
      avatar:   loop.avatar,
      followers: 0,
    }),
  });
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

async function dbDeleteLoop(id) {
  return sb("DELETE", "loops", { match: { id } });
}

function normaliseLoop(l) {
  return {
    ...l,
    podcasts: Array.isArray(l.podcasts) ? l.podcasts : [],
  };
}

// ── LOOP FOLLOWS ──
async function dbGetMyLoopFollows(username) {
  try {
    const url = `${SUPABASE_URL}/rest/v1/loop_follows?username=eq.${encodeURIComponent(username)}&select=loop_id`;
    const res = await fetch(url, { headers: { "apikey": SUPABASE_ANON, "Authorization": "Bearer " + SUPABASE_ANON } });
    if (!res.ok) return [];
    const data = await res.json();
    return data.map(r => r.loop_id);
  } catch(e) { return []; }
}

async function dbFollowLoop(username, loop_id) {
  // increment follower count
  await sbRpc("increment_followers", { loop_id_param: loop_id });
  return fetch(`${SUPABASE_URL}/rest/v1/loop_follows`, {
    method: "POST",
    headers: {
      "apikey": SUPABASE_ANON,
      "Authorization": "Bearer " + SUPABASE_ANON,
      "Content-Type": "application/json",
      "Prefer": "resolution=ignore-duplicates",
    },
    body: JSON.stringify({ username, loop_id }),
  });
}

async function dbUnfollowLoop(username, loop_id) {
  await fetch(`${SUPABASE_URL}/rest/v1/loops?id=eq.${loop_id}`, {
    method: "PATCH",
    headers: {
      "apikey": SUPABASE_ANON,
      "Authorization": "Bearer " + SUPABASE_ANON,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ followers: -1 }), // handled via DB function below
  });
  return sb("DELETE", "loop_follows", { match: { username, loop_id } });
}

// Simpler follower count: just count rows
async function dbGetFollowerCount(loop_id) {
  const url = `${SUPABASE_URL}/rest/v1/loop_follows?loop_id=eq.${loop_id}&select=username`;
  const res = await fetch(url, {
    headers: { "apikey": SUPABASE_ANON, "Authorization": "Bearer " + SUPABASE_ANON, "Prefer": "count=exact" },
  });
  const count = res.headers.get("content-range");
  if (count) {
    const parts = count.split("/");
    return parseInt(parts[1]) || 0;
  }
  return 0;
}

// Follow/unfollow with correct count update
async function dbToggleLoopFollow(username, loop_id, isCurrentlyFollowing) {
  if (isCurrentlyFollowing) {
    // unfollow: delete row and decrement
    await sb("DELETE", "loop_follows", { match: { username, loop_id } });
    const { data: loop } = await sb("GET", "loops", { match: { id: loop_id }, select: "followers" });
    if (loop && loop[0]) {
      const newCount = Math.max(0, (loop[0].followers || 0) - 1);
      await fetch(`${SUPABASE_URL}/rest/v1/loops?id=eq.${loop_id}`, {
        method: "PATCH",
        headers: { "apikey": SUPABASE_ANON, "Authorization": "Bearer " + SUPABASE_ANON, "Content-Type": "application/json" },
        body: JSON.stringify({ followers: newCount }),
      });
    }
  } else {
    // follow: insert row and increment
    await fetch(`${SUPABASE_URL}/rest/v1/loop_follows`, {
      method: "POST",
      headers: {
        "apikey": SUPABASE_ANON, "Authorization": "Bearer " + SUPABASE_ANON,
        "Content-Type": "application/json", "Prefer": "resolution=ignore-duplicates",
      },
      body: JSON.stringify({ username, loop_id }),
    });
    const { data: loop } = await sb("GET", "loops", { match: { id: loop_id }, select: "followers" });
    if (loop && loop[0]) {
      const newCount = (loop[0].followers || 0) + 1;
      await fetch(`${SUPABASE_URL}/rest/v1/loops?id=eq.${loop_id}`, {
        method: "PATCH",
        headers: { "apikey": SUPABASE_ANON, "Authorization": "Bearer " + SUPABASE_ANON, "Content-Type": "application/json" },
        body: JSON.stringify({ followers: newCount }),
      });
    }
  }
}

// ── USER FOLLOWS ──
async function dbGetMyUserFollows(follower) {
  try {
    const url = `${SUPABASE_URL}/rest/v1/user_follows?follower=eq.${encodeURIComponent(follower)}&select=following`;
    const res = await fetch(url, { headers: { "apikey": SUPABASE_ANON, "Authorization": "Bearer " + SUPABASE_ANON } });
    if (!res.ok) return [];
    const data = await res.json();
    return data.map(r => r.following);
  } catch(e) { return []; }
}

async function dbToggleUserFollow(follower, following, isCurrentlyFollowing) {
  if (isCurrentlyFollowing) {
    return sb("DELETE", "user_follows", { match: { follower, following } });
  } else {
    return fetch(`${SUPABASE_URL}/rest/v1/user_follows`, {
      method: "POST",
      headers: {
        "apikey": SUPABASE_ANON, "Authorization": "Bearer " + SUPABASE_ANON,
        "Content-Type": "application/json", "Prefer": "resolution=ignore-duplicates",
      },
      body: JSON.stringify({ follower, following }),
    });
  }
}

// ── WAITLIST ──
async function dbJoinWaitlist(email) {
  return fetch(`${SUPABASE_URL}/rest/v1/waitlist`, {
    method: "POST",
    headers: {
      "apikey": SUPABASE_ANON, "Authorization": "Bearer " + SUPABASE_ANON,
      "Content-Type": "application/json", "Prefer": "resolution=ignore-duplicates",
    },
    body: JSON.stringify({ email }),
  });
}
