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
      id: String(row.id),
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
      new Map(merged.map((item) => [String(item.id || item.name), item])).values()
    );
  } catch {
    return localArray;
  }
};

export const syncVenueToSupabase = async (venue) => {
  if (!venue || !venue.name) return false;
  try {
    const payload = {
      id: String(venue.id || `VEN-${Date.now()}`),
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

export const syncReservationToSupabase = async (booking) => {
  if (!booking) return false;
  try {
    const payload = {
      id: booking.id,
      pass_code: booking.passCode || booking.pass_code || booking.id || '',
      user_id: booking.userId || null,
      user_email: booking.userEmail || '',
      user_name: booking.userName || 'VIP Partygoer',
      venue_id: String(booking.venueId || ''),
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
      query = query.eq('venue_id', String(filters.venueId));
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
      venueId: String(row.venue_id || ''),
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