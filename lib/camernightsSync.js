'use client';

import { supabase } from '@/lib/supabaseClient';

export const DEFAULT_VENUE_IMAGE =
  'https://images.unsplash.com/photo-1566737236500-c8ac43014a67?auto=format&fit=crop&q=80&w=1000';

export const DEFAULT_STAFF_IMAGE =
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=400';

export const MEDIA_BUCKET = 'camernights-media';

export const safeParseJSON = (raw, fallback) => {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
};

export const formatXAFPrice = (rawValue) => {
  if (rawValue === null || rawValue === undefined) return '';
  const str = String(rawValue).trim();
  if (!str) return '';
  const digitsOnly = str.replace(/[^0-9]/g, '');
  if (!digitsOnly) {
    return str.toUpperCase().includes('XAF') ? str : `${str} XAF`;
  }
  const numericAmount = Number(digitsOnly);
  if (Number.isNaN(numericAmount)) return str;
  return `${numericAmount.toLocaleString('en-US')} XAF`;
};

export const slugifyVenueName = (name = '') =>
  String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

export const normalizeVenueId = (rawId, venueName = '') => {
  const cleaned = String(rawId || '').trim();
  if (cleaned) {
    return cleaned.toLowerCase();
  }
  const slug = slugifyVenueName(venueName);
  return slug || 'venue';
};

export const setActiveUserSession = (userObj) => {
  if (typeof window === 'undefined' || !userObj) return;
  localStorage.removeItem('camernights_admin_profile');
  const displayName = (
    userObj.fullName ||
    userObj.full_name ||
    userObj.name ||
    (userObj.email ? userObj.email.split('@')[0] : '') ||
    'VIP Member'
  ).trim();

  const normalized = {
    id: userObj.id || '',
    email: (userObj.email || '').trim().toLowerCase(),
    fullName: displayName,
    name: displayName,
    role: 'user',
    isLoggedIn: true,
  };
  localStorage.setItem('camernights_user_profile', JSON.stringify(normalized));
  window.dispatchEvent(new Event('storage'));
};

export const setActiveAdminSession = (adminObj) => {
  if (typeof window === 'undefined' || !adminObj) return;
  localStorage.removeItem('camernights_user_profile');
  const normalizedVenueId = normalizeVenueId(
    adminObj.venueId || adminObj.venue_id || adminObj.id,
    adminObj.venueName || adminObj.venue_name || adminObj.name
  );
  const normalized = {
    ...adminObj,
    id: adminObj.id || normalizedVenueId,
    venueId: normalizedVenueId,
    venueName: adminObj.venueName || adminObj.venue_name || adminObj.name || 'VIP VENUE',
    venueCity: adminObj.venueCity || adminObj.venue_city || adminObj.city || 'Douala',
    city: adminObj.city || adminObj.venueCity || adminObj.venue_city || 'Douala',
    email: (adminObj.email || '').trim().toLowerCase(),
    role: 'admin',
    isLoggedIn: true,
  };
  localStorage.setItem('camernights_admin_profile', JSON.stringify(normalized));
  window.dispatchEvent(new Event('storage'));
};

export const clearRoleSessions = async (role = 'all') => {
  if (typeof window === 'undefined') return;
  if (role === 'user' || role === 'all') {
    localStorage.removeItem('camernights_user_profile');
  }
  if (role === 'admin' || role === 'all') {
    localStorage.removeItem('camernights_admin_profile');
  }
  if (role === 'all') {
    try {
      await supabase.auth.signOut();
    } catch {
      // Ignore signOut error when clearing local session
    }
  }
  window.dispatchEvent(new Event('storage'));
};

export const compressImageToDataUrl = (file, maxWidth = 800, maxHeight = 800, quality = 0.75) =>
  new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('No file provided'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = (event) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Failed to decode image'));
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }
        } else if (height > maxHeight) {
          width = Math.round((width * maxHeight) / height);
          height = maxHeight;
        }

        const canvas = document.createElement('canvas');
        canvas.width = width || 300;
        canvas.height = height || 300;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  });

const dataUrlToBlob = (dataUrl) => {
  const parts = String(dataUrl || '').split(',');
  if (parts.length < 2) return null;
  const mimeMatch = parts[0].match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const binary = atob(parts[1]);
  const array = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    array[i] = binary.charCodeAt(i);
  }
  return new Blob([array], { type: mime });
};

export const uploadVenueImage = async (
  fileOrDataUrl,
  folder = 'general',
  maxWidth = 800,
  maxHeight = 800,
  quality = 0.75
) => {
  if (!fileOrDataUrl) return '';

  let compressedDataUrl = '';
  if (typeof fileOrDataUrl === 'string') {
    compressedDataUrl = fileOrDataUrl;
  } else {
    compressedDataUrl = await compressImageToDataUrl(fileOrDataUrl, maxWidth, maxHeight, quality);
  }

  try {
    const blob = dataUrlToBlob(compressedDataUrl);
    if (!blob) return compressedDataUrl;

    const cleanFolder = String(folder || 'general')
      .toLowerCase()
      .replace(/[^a-z0-9/_-]+/g, '-');
    const filePath = `${cleanFolder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;

    const { error: uploadError } = await supabase.storage
      .from(MEDIA_BUCKET)
      .upload(filePath, blob, {
        contentType: blob.type || 'image/jpeg',
        upsert: true,
      });

    if (uploadError) {
      return compressedDataUrl;
    }

    const { data } = supabase.storage.from(MEDIA_BUCKET).getPublicUrl(filePath);
    return data?.publicUrl || compressedDataUrl;
  } catch {
    return compressedDataUrl;
  }
};

export const mapVenueRow = (row) => {
  const city = row.city || row.venue_city || 'Douala';
  const name = row.name || row.venue_name || 'VIP VENUE';
  const id = normalizeVenueId(row.id || row.venue_id, name);
  return {
    id,
    ownerId: row.owner_id || row.ownerId || '',
    ownerEmail: (row.owner_email || row.ownerEmail || '').trim().toLowerCase(),
    name,
    city,
    location: row.location || `${city} Centre, Cameroon`,
    category: row.category || 'VERIFIED VIP',
    rating: Number(row.rating ?? 5.0),
    reviewsCount: Number(row.reviews_count ?? row.reviewsCount ?? 0),
    minSpend: formatXAFPrice(row.min_spend || row.minSpend) || '25,000 XAF',
    tags: Array.isArray(row.tags) ? row.tags : ['VIP Table Service', 'Bottle Service', 'Live DJ'],
    image: row.image || row.image_url || DEFAULT_VENUE_IMAGE,
  };
};

export const fetchPublicVenues = async () => {
  try {
    const { data, error } = await supabase
      .from('venues')
      .select('*')
      .order('created_at', { ascending: true });

    if (error || !Array.isArray(data)) {
      return [];
    }

    const mapped = data.map(mapVenueRow).filter((v) => v.name && v.name.trim().length > 0);
    return Array.from(new Map(mapped.map((v) => [normalizeVenueId(v.id, v.name), v])).values());
  } catch {
    return [];
  }
};

export const fetchMergedVenues = async (localVenues = []) => {
  const dbVenues = await fetchPublicVenues();
  if (dbVenues.length > 0) {
    return dbVenues;
  }
  const localArray = Array.isArray(localVenues) ? localVenues.map(mapVenueRow) : [];
  return Array.from(new Map(localArray.map((v) => [normalizeVenueId(v.id, v.name), v])).values());
};

export const syncVenueToSupabase = async (venue) => {
  if (!venue || !venue.name) return false;
  try {
    const venueId = normalizeVenueId(venue.id || venue.venueId || venue.venue_id, venue.name);
    const city = venue.city || venue.venueCity || venue.venue_city || 'Douala';
    const imageUrl =
      venue.image || venue.heroImage || venue.profilePic || venue.image_url || DEFAULT_VENUE_IMAGE;

    const payload = {
      id: venueId,
      owner_id: venue.ownerId || venue.owner_id || null,
      owner_email: (venue.ownerEmail || venue.owner_email || '').trim().toLowerCase(),
      name: String(venue.name).trim(),
      city: String(city).trim(),
      location: venue.location || `${String(city).trim()} Centre, Cameroon`,
      category: venue.category || 'VERIFIED VIP',
      rating: Number(venue.rating ?? 5.0),
      reviews_count: Number(venue.reviewsCount ?? venue.reviews_count ?? 0),
      min_spend: formatXAFPrice(venue.minSpend || venue.min_spend) || '25,000 XAF',
      tags: Array.isArray(venue.tags) ? venue.tags : ['VIP Table Service', 'Bottle Service', 'Live DJ'],
      image: imageUrl,
    };

    const { error } = await supabase.from('venues').upsert(payload, { onConflict: 'id' });
    return !error;
  } catch {
    return false;
  }
};

export const fetchManagerVenueByEmail = async (email = '') => {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail) return null;

  try {
    const { data, error } = await supabase
      .from('venues')
      .select('*')
      .ilike('owner_email', cleanEmail)
      .limit(1);

    if (error || !Array.isArray(data) || data.length === 0) {
      return null;
    }

    return mapVenueRow(data[0]);
  } catch {
    return null;
  }
};

export const syncVenueItemsToSupabase = async (venueId, section, items = [], venueName = '') => {
  const normalizedVenueId = normalizeVenueId(venueId, venueName);
  if (!normalizedVenueId || !section) return false;
  const list = Array.isArray(items) ? items : [];

  try {
    const { data: existingRows, error: fetchError } = await supabase
      .from('venue_items')
      .select('id')
      .eq('venue_id', normalizedVenueId)
      .eq('section', section);

    if (fetchError) return false;

    const nowMs = Date.now();
    const rows = list.map((item, idx) => {
      const itemKey = String(item?.id ?? `${section}-${idx}`);
      return {
        id: `${normalizedVenueId}::${section}::${itemKey}`,
        venue_id: normalizedVenueId,
        venue_name: venueName || '',
        section,
        payload: {
          ...item,
          sortOrder: idx,
        },
        updated_at: new Date(nowMs - idx * 1000).toISOString(),
      };
    });

    const activeIds = new Set(rows.map((r) => r.id));
    const staleIds = (existingRows || [])
      .map((r) => r.id)
      .filter((id) => !activeIds.has(id));

    if (staleIds.length > 0) {
      await supabase.from('venue_items').delete().in('id', staleIds);
    }

    if (rows.length > 0) {
      const { error: upsertError } = await supabase
        .from('venue_items')
        .upsert(rows, { onConflict: 'id' });
      if (upsertError) return false;
    }

    return true;
  } catch {
    return false;
  }
};

export const fetchVenueItems = async (venueId, section, fallbackItems = []) => {
  const normalizedVenueId = normalizeVenueId(venueId);
  const localList = Array.isArray(fallbackItems) ? fallbackItems : [];
  if (!normalizedVenueId || !section) return localList;

  try {
    const { data, error } = await supabase
      .from('venue_items')
      .select('payload, updated_at')
      .eq('venue_id', normalizedVenueId)
      .eq('section', section);

    if (error || !Array.isArray(data)) {
      return localList;
    }

    const items = data.map((row) => row.payload).filter(Boolean);
    items.sort((a, b) => {
      const orderA = typeof a?.sortOrder === 'number' ? a.sortOrder : Number.MAX_SAFE_INTEGER;
      const orderB = typeof b?.sortOrder === 'number' ? b.sortOrder : Number.MAX_SAFE_INTEGER;
      return orderA - orderB;
    });
    return items;
  } catch {
    return localList;
  }
};

export const syncReservationToSupabase = async (booking) => {
  if (!booking) return false;
  try {
    const payload = {
      id: booking.id,
      pass_code: booking.passCode || booking.pass_code || booking.id || '',
      user_id: booking.userId || null,
      user_email: (booking.userEmail || '').trim().toLowerCase(),
      user_name: booking.userName || 'Guest',
      venue_id: normalizeVenueId(booking.venueId, booking.venueName),
      venue_name: booking.venueName || '',
      venue_city: booking.venueCity || '',
      table_type: booking.tableType || booking.tableName || '',
      guests: booking.guests || '',
      booking_date: booking.date || '',
      booking_time: booking.time || '',
      price: formatXAFPrice(booking.price) || '0 XAF',
      status: booking.status || 'Pending',
    };
    const { error } = await supabase.from('reservations').upsert(payload, { onConflict: 'id' });
    return !error;
  } catch {
    return false;
  }
};

export const fetchMergedReservations = async (localBookings = [], filters = {}) => {
  const localArray = Array.isArray(localBookings) ? localBookings : [];
  try {
    let query = supabase.from('reservations').select('*').order('created_at', { ascending: false });
    if (filters.venueId) {
      query = query.eq('venue_id', normalizeVenueId(filters.venueId));
    }
    if (filters.userEmail) {
      query = query.ilike('user_email', filters.userEmail.trim());
    }

    const { data, error } = await query;
    if (error || !Array.isArray(data)) {
      return localArray;
    }

    const dbNormalized = data.map((row) => ({
      id: row.id,
      passCode: row.pass_code || row.id,
      userId: row.user_id || null,
      userEmail: row.user_email || '',
      userName: row.user_name || 'Guest',
      venueId: normalizeVenueId(row.venue_id, row.venue_name),
      venueName: row.venue_name || '',
      venueCity: row.venue_city || '',
      tableType: row.table_type || '',
      tableName: row.table_type || '',
      guests: row.guests || '',
      date: row.booking_date || '',
      time: row.booking_time || '',
      price: formatXAFPrice(row.price) || '0 XAF',
      status: row.status || 'Pending',
    }));

    const merged = [...dbNormalized, ...localArray];
    return Array.from(new Map(merged.map((item) => [String(item.id), item])).values());
  } catch {
    return localArray;
  }
};

export const syncReviewToSupabase = async (venueId, review) => {
  const normalizedVenueId = normalizeVenueId(venueId);
  if (!normalizedVenueId || !review) return false;
  try {
    const payload = {
      id: `${normalizedVenueId}::review::${review.id || Date.now()}`,
      venue_id: normalizedVenueId,
      section: 'reviews',
      payload: review,
      updated_at: new Date().toISOString(),
    };
    const { error } = await supabase.from('venue_items').upsert(payload, { onConflict: 'id' });
    return !error;
  } catch {
    return false;
  }
};

export const fetchVenueReviews = async (venueId, fallbackReviews = []) => {
  return fetchVenueItems(venueId, 'reviews', fallbackReviews);
};