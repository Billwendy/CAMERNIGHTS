'use client';

import { supabase } from '@/lib/supabaseClient';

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
  const digitsOnly = String(rawValue).replace(/[^0-9]/g, '');
  if (!digitsOnly) return '';
  const numericAmount = Number(digitsOnly);
  if (Number.isNaN(numericAmount)) return '';
  return `${numericAmount.toLocaleString('en-US')} XAF`;
};

export const normalizeVenueId = (rawId, venueName = '') => {
  const cleaned = String(rawId || '').trim();
  if (cleaned) {
    if (cleaned.toLowerCase() === 'le-chateau-club' || cleaned.toLowerCase() === 'chateau-vip') {
      return '1';
    }
    return cleaned;
  }
  const nameKey = String(venueName || '').trim().toLowerCase();
  if (!nameKey || nameKey === 'le chateau club' || nameKey === 'chateau vip') {
    return '1';
  }
  return nameKey.replace(/[^a-z0-9]+/g, '-');
};

export const setActiveUserSession = (userObj) => {
  if (typeof window === 'undefined' || !userObj) return;
  localStorage.removeItem('camernights_admin_profile');
  const normalized = {
    id: userObj.id || '',
    email: userObj.email || '',
    fullName:
      userObj.fullName ||
      userObj.name ||
      (userObj.email ? userObj.email.split('@')[0] : 'VIP Member'),
    name:
      userObj.name ||
      userObj.fullName ||
      (userObj.email ? userObj.email.split('@')[0] : 'VIP Member'),
    role: 'user',
    isLoggedIn: true,
  };
  localStorage.setItem('camernights_user_profile', JSON.stringify(normalized));
  window.dispatchEvent(new Event('storage'));
};

export const setActiveAdminSession = (adminObj) => {
  if (typeof window === 'undefined' || !adminObj) return;
  localStorage.removeItem('camernights_user_profile');
  const normalized = {
    ...adminObj,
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
      // Ignore signOut error when using local session
    }
  }
  window.dispatchEvent(new Event('storage'));
};

export const fetchMergedVenues = async (localVenues = []) => {
  const localArray = Array.isArray(localVenues) ? localVenues : [];
  try {
    const { data, error } = await supabase.from('venues').select('*');
    if (error || !Array.isArray(data)) {
      return localArray;
    }

    const dbNormalized = data.map((row) => ({
      id: normalizeVenueId(row.id, row.name),
      ownerId: row.owner_id || row.ownerId || '',
      ownerEmail: row.owner_email || row.ownerEmail || '',
      name: row.name || 'VIP VENUE',
      city: row.city || 'Buea',
      location: row.location || `${row.city || 'Buea'} Centre, ${row.city || 'Buea'}`,
      category: row.category || 'VERIFIED VIP',
      rating: row.rating ?? 4.9,
      reviewsCount: row.reviews_count ?? row.reviewsCount ?? 1,
      minSpend: formatXAFPrice(row.min_spend || row.minSpend) || '25,000 XAF',
      tags: Array.isArray(row.tags) ? row.tags : ['VIP Table Service', 'Bottle Service'],
      image:
        row.image ||
        row.image_url ||
        'https://images.unsplash.com/photo-1566737236500-c8ac43014a67?auto=format&fit=crop&q=80&w=1000',
    }));

    const merged = [...dbNormalized, ...localArray];
    return Array.from(
      new Map(
        merged.map((item) => [normalizeVenueId(item.id, item.name) || item.name, item])
      ).values()
    );
  } catch {
    return localArray;
  }
};

export const syncVenueToSupabase = async (venue) => {
  if (!venue || !venue.name) return false;
  try {
    const venueId = normalizeVenueId(venue.id || venue.venueId, venue.name);
    const payload = {
      id: venueId,
      owner_id: venue.ownerId || venue.owner_id || null,
      owner_email: venue.ownerEmail || venue.owner_email || '',
      name: venue.name,
      city: venue.city || 'Buea',
      location: venue.location || `${venue.city || 'Buea'} Centre, ${venue.city || 'Buea'}`,
      category: venue.category || 'VERIFIED VIP',
      rating: venue.rating ?? 5.0,
      reviews_count: venue.reviewsCount ?? venue.reviews_count ?? 1,
      min_spend: venue.minSpend || venue.min_spend || '25,000 XAF',
      tags: Array.isArray(venue.tags) ? venue.tags : ['VIP Table Service', 'Bottle Service', 'Live DJ'],
      image:
        venue.image ||
        'https://images.unsplash.com/photo-1566737236500-c8ac43014a67?auto=format&fit=crop&q=80&w=1000',
    };
    const { error } = await supabase.from('venues').upsert(payload, { onConflict: 'id' });
    return !error;
  } catch {
    return false;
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

    const rows = list.map((item, idx) => {
      const itemKey = String(item?.id ?? `${section}-${idx}-${Date.now()}`);
      return {
        id: `${normalizedVenueId}::${section}::${itemKey}`,
        venue_id: normalizedVenueId,
        venue_name: venueName || '',
        section,
        payload: item,
        updated_at: new Date().toISOString(),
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
      .eq('section', section)
      .order('updated_at', { ascending: false });

    if (error || !Array.isArray(data)) {
      return localList;
    }

    return data.map((row) => row.payload).filter(Boolean);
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
      user_email: booking.userEmail || '',
      user_name: booking.userName || 'VIP Partygoer',
      venue_id: normalizeVenueId(booking.venueId, booking.venueName),
      venue_name: booking.venueName || '',
      venue_city: booking.venueCity || '',
      table_type: booking.tableType || booking.tableName || '',
      guests: booking.guests || '',
      booking_date: booking.date || '',
      booking_time: booking.time || '',
      price: booking.price || '0 XAF',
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
      userName: row.user_name || 'VIP Partygoer',
      venueId: normalizeVenueId(row.venue_id, row.venue_name),
      venueName: row.venue_name || '',
      venueCity: row.venue_city || '',
      tableType: row.table_type || '',
      tableName: row.table_type || '',
      guests: row.guests || '',
      date: row.booking_date || '',
      time: row.booking_time || '',
      price: row.price || '0 XAF',
      status: row.status || 'Pending',
    }));

    const merged = [...dbNormalized, ...localArray];
    return Array.from(new Map(merged.map((item) => [String(item.id), item])).values());
  } catch {
    return localArray;
  }
};