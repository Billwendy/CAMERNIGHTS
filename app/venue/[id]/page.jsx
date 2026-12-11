'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import { MapPin, Navigation, ChevronLeft, ShieldCheck, X, Star } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import {
  DEFAULT_VENUE_IMAGE,
  DEFAULT_STAFF_IMAGE,
  formatXAFPrice,
  normalizeVenueId,
  fetchPublicVenues,
  fetchVenueItems,
  fetchVenueReviews,
  syncReviewToSupabase,
  syncReservationToSupabase,
} from '@/lib/camernightsSync';

function buildUniquePassCode({ bookingId, guestName, tableName, date, time }) {
  const cleanName =
    (guestName || 'GUEST')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 10) || 'GUEST';
  const cleanTable =
    (tableName || 'TABLE')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 12) || 'TABLE';
  const cleanDate = (date || 'TODAY').replace(/[^0-9]/g, '') || 'TODAY';
  const cleanTime = (time || '2200').replace(/[^0-9]/g, '') || '2200';
  return `${bookingId}-${cleanName}-${cleanTable}-${cleanDate}-${cleanTime}`;
}

function VenueDetailContent() {
  const params = useParams();
  const router = useRouter();
  const rawVenueId = String(params?.id || '');
  const venueId = normalizeVenueId(rawVenueId);

  const [lang, setLang] = useState('EN');
  const [venue, setVenue] = useState(null);
  const [activeTab, setActiveTab] = useState('menu'); // 'menu', 'services', 'gallery', 'staff', 'events'

  const [tables, setTables] = useState([]);
  const [drinks, setDrinks] = useState([]);
  const [services, setServices] = useState([]);
  const [gallery, setGallery] = useState([]);
  const [staff, setStaff] = useState([]);
  const [events, setEvents] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [newReviewText, setNewReviewText] = useState('');
  const [newReviewRating, setNewReviewRating] = useState(5);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedTable, setSelectedTable] = useState(null);
  const [guestCount, setGuestCount] = useState('4-6 Guests');
  const [bookingDate, setBookingDate] = useState('');
  const [bookingTime, setBookingTime] = useState('22:00');

  // Full-Photo Lightbox State
  const [lightboxPhoto, setLightboxPhoto] = useState(null);

  const loadVenueData = useCallback(async () => {
    const publicVenues = await fetchPublicVenues();
    const foundVenue =
      publicVenues.find(
        (v) =>
          normalizeVenueId(v.id, v.name) === venueId ||
          String(v.id) === rawVenueId
      ) || null;

    const resolvedVenue = foundVenue
      ? {
          ...foundVenue,
          id: normalizeVenueId(foundVenue.id, foundVenue.name),
          image: foundVenue.image || DEFAULT_VENUE_IMAGE,
          minSpend: formatXAFPrice(foundVenue.minSpend) || '25,000 XAF',
        }
      : {
          id: venueId,
          name: 'VIP VENUE',
          location: 'Douala Centre, Cameroon',
          category: 'VERIFIED VIP',
          minSpend: '25,000 XAF',
          image: DEFAULT_VENUE_IMAGE,
        };

    setVenue(resolvedVenue);

    const [
      syncedTables,
      syncedDrinks,
      syncedServices,
      syncedGallery,
      syncedStaff,
      syncedEvents,
      syncedReviews,
    ] = await Promise.all([
      fetchVenueItems(venueId, 'tables', []),
      fetchVenueItems(venueId, 'drinks', []),
      fetchVenueItems(venueId, 'services', []),
      fetchVenueItems(venueId, 'gallery', []),
      fetchVenueItems(venueId, 'staff', []),
      fetchVenueItems(venueId, 'events', []),
      fetchVenueReviews(venueId, []),
    ]);

    setTables(syncedTables);
    setDrinks(syncedDrinks);
    setServices(syncedServices);
    setGallery(syncedGallery);
    setStaff(
      syncedStaff.map((s) => ({
        ...s,
        photo: s.photo || s.photoUrl || s.image || DEFAULT_STAFF_IMAGE,
      }))
    );
    setEvents(syncedEvents);
    setReviews(syncedReviews);
  }, [venueId, rawVenueId]);

  useEffect(() => {
    const savedLang = localStorage.getItem('camernights_lang');
    if (savedLang) setLang(savedLang);

    loadVenueData();

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        loadVenueData();
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    const channel = supabase
      .channel(`venue-detail-live-${venueId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'venues' },
        () => loadVenueData()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'venue_items' },
        (payload) => {
          const rowVenueId = normalizeVenueId(payload?.new?.venue_id || payload?.old?.venue_id);
          if (!rowVenueId || rowVenueId === venueId) {
            loadVenueData();
          }
        }
      )
      .subscribe();

    return () => {
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      supabase.removeChannel(channel);
    };
  }, [venueId, loadVenueData]);

  const openLightbox = (url, caption = '') => {
    if (!url) return;
    setLightboxPhoto({ url, caption });
  };

  const handleOpenBooking = (tableName, tablePrice) => {
    const rawUserProfile = localStorage.getItem('camernights_user_profile');
    const parsedUser = rawUserProfile ? JSON.parse(rawUserProfile) : null;
    if (!parsedUser || !parsedUser.isLoggedIn) {
      alert(
        lang === 'EN'
          ? 'Please log in or sign up before reserving VIP tables!'
          : 'Veuillez vous connecter ou vous inscrire avant de réserver des tables VIP !'
      );
      router.push('/auth?role=user');
      return;
    }
    setSelectedTable({
      name: tableName,
      price: formatXAFPrice(tablePrice) || tablePrice,
    });
    setIsModalOpen(true);
  };

  const handleConfirmReservation = async (e) => {
    e.preventDefault();
    const rawUserProfile = localStorage.getItem('camernights_user_profile');
    const userProfile = rawUserProfile ? JSON.parse(rawUserProfile) : {};
    const isAuthenticatedUser = Boolean(userProfile && userProfile.isLoggedIn);
    const guestName = isAuthenticatedUser
      ? userProfile.fullName || userProfile.name || 'VIP Partygoer'
      : 'Guest';
    const userEmail = isAuthenticatedUser ? (userProfile.email || '').trim().toLowerCase() : '';
    const bookingId = `RES-${Math.floor(1000 + Math.random() * 9000)}`;
    const chosenDate = bookingDate || 'Today';
    const chosenTime = bookingTime || '22:00';
    const formattedSpend = formatXAFPrice(selectedTable.price) || selectedTable.price;
    const passCode = buildUniquePassCode({
      bookingId,
      guestName,
      tableName: selectedTable.name,
      date: chosenDate,
      time: chosenTime,
    });

    const newBooking = {
      id: bookingId,
      passCode,
      userId: userProfile.id || null,
      userEmail,
      userName: guestName,
      venueId,
      venueName: venue.name,
      venueCity: venue.location,
      tableType: selectedTable.name,
      tableName: selectedTable.name,
      guests: guestCount,
      date: chosenDate,
      time: chosenTime,
      price: formattedSpend,
      status: 'Pending',
      createdAt: new Date().toISOString(),
    };

    const existingBookings = JSON.parse(localStorage.getItem('camernights_admin_bookings') || '[]');
    localStorage.setItem(
      'camernights_admin_bookings',
      JSON.stringify([newBooking, ...existingBookings])
    );

    if (userEmail) {
      const userKey = userEmail.toLowerCase();
      const userBookingsKey = `camernights_user_bookings_${userKey}`;
      const existingUserBookings = JSON.parse(localStorage.getItem(userBookingsKey) || '[]');
      localStorage.setItem(
        userBookingsKey,
        JSON.stringify([newBooking, ...existingUserBookings])
      );
    }

    await syncReservationToSupabase(newBooking);

    window.dispatchEvent(new Event('camernights_new_booking'));
    window.dispatchEvent(new Event('storage'));

    setIsModalOpen(false);
    alert(
      lang === 'EN'
        ? 'VVIP Table Reservation Request Sent successfully!'
        : 'Demande de réservation de table VVIP envoyée avec succès !'
    );
    router.push('/bookings');
  };

  const handleAddReview = async (e) => {
    e.preventDefault();
    if (!newReviewText.trim()) return;
    const rawUserProfile = localStorage.getItem('camernights_user_profile');
    const userProfile = rawUserProfile ? JSON.parse(rawUserProfile) : null;
    const isAuthenticatedUser = Boolean(userProfile && userProfile.isLoggedIn);

    const reviewerName = isAuthenticatedUser
      ? (
          userProfile.fullName ||
          userProfile.name ||
          (userProfile.email ? userProfile.email.split('@')[0] : '') ||
          'VIP Partygoer'
        ).trim()
      : 'Guest';

    const newReview = {
      id: Date.now(),
      author: reviewerName,
      isGuest: !isAuthenticatedUser,
      rating: Number(newReviewRating),
      comment: newReviewText.trim(),
      date: new Date().toISOString().split('T')[0],
    };

    const updatedReviews = [newReview, ...reviews];
    setReviews(updatedReviews);
    await syncReviewToSupabase(venueId, newReview);
    setNewReviewText('');
    alert(lang === 'EN' ? 'Review published successfully!' : 'Avis publié avec succès !');
  };

  if (!venue) return null;

  const averageRating =
    reviews.length > 0
      ? (reviews.reduce((acc, r) => acc + Number(r.rating || 5), 0) / reviews.length).toFixed(1)
      : Number(venue.rating ?? 5.0).toFixed(1);

  const t = {
    EN: {
      back: 'Back',
      tablesHeader: 'VVIP TABLES & BOOTHS',
      minSpend: 'Minimum Spend',
      reserveBtn: 'Book Table',
      noTables: 'No VIP tables have been added for this venue yet.',
      gps: 'GPS Directions',
      menuTab: 'Bottle Menu',
      servicesTab: 'Special Services',
      galleryTab: 'Photo Gallery',
      staffTab: 'Meet Our Staff',
      eventsTab: 'Upcoming Events',
      close: 'Close',
      confirmBooking: 'Confirm VVIP Reservation',
      reviewsHeader: 'CUSTOMER REVIEWS & RATINGS',
      writeReview: 'Leave a Review',
      submitReview: 'Publish Review',
    },
    FR: {
      back: 'Retour',
      tablesHeader: 'TABLES & SALONS VVIP',
      minSpend: 'Consommation Minimum',
      reserveBtn: 'Réserver',
      noTables: 'Aucune table VIP ajoutée pour ce lieu pour le moment.',
      gps: 'Itinéraire GPS',
      menuTab: 'Menu Bouteilles',
      servicesTab: 'Services Spéciaux',
      galleryTab: 'Galerie Photo',
      staffTab: 'Notre Équipe',
      eventsTab: 'Événements à venir',
      close: 'Fermer',
      confirmBooking: 'Confirmer la Réservation VVIP',
      reviewsHeader: 'AVIS & NOTATIONS CLIENTS',
      writeReview: 'Laisser un avis',
      submitReview: "Publier l'avis",
    },
  }[lang];

  return (
    <div className="w-full min-h-screen bg-[#111319] text-[#F5F5F7] font-sans pb-32 select-none">
      <div className="relative h-72 sm:h-96 w-full">
        <img
          src={venue.image || DEFAULT_VENUE_IMAGE}
          alt={venue.name}
          onClick={() => openLightbox(venue.image || DEFAULT_VENUE_IMAGE, venue.name)}
          className="w-full h-full object-cover cursor-pointer"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#111319] via-black/40 to-transparent pointer-events-none" />

        <div className="absolute top-4 left-4 right-4 flex items-center justify-between">
          <Link
            href="/"
            className="bg-[#12141C]/80 backdrop-blur-md border border-[#222634] text-[#E5B800] p-2.5 rounded-2xl flex items-center gap-2 hover:bg-[#12141C] transition"
          >
            <ChevronLeft size={16} />
            <span>{t.back}</span>
          </Link>

          <span className="bg-[#E5B800] text-[#12141C] text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-wider flex items-center gap-1 shadow-lg">
            <ShieldCheck size={13} /> VERIFIED
          </span>
        </div>

        <div className="absolute bottom-6 left-6 right-6 space-y-1 pointer-events-none">
          <div className="flex items-center gap-3">
            <span className="text-[10px] font-extrabold text-[#E5B800] tracking-widest uppercase">
              {venue.category || 'VERIFIED VIP'}
            </span>
            <div className="flex items-center gap-1 bg-[#12141C]/80 px-2.5 py-0.5 rounded-full border border-[#222634]">
              <Star size={12} className="text-[#E5B800] fill-[#E5B800]" />
              <span className="text-[10px] font-black text-white">
                {averageRating} ({reviews.length} reviews)
              </span>
            </div>
          </div>
          <h1 className="text-2xl sm:text-4xl font-serif font-black text-white">{venue.name}</h1>
          <p className="text-xs text-[#828B9E] flex items-center gap-1">
            <MapPin size={13} className="text-[#E5B800]" /> {venue.location}
          </p>
        </div>
      </div>

      <main className="max-w-4xl mx-auto px-4 pt-6 space-y-6">
        <div className="flex gap-3">
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
              venue.name + ' ' + venue.location
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 bg-[#181B26] border border-[#282E3E] hover:border-[#E5B800] text-white font-bold text-xs py-3.5 px-4 rounded-2xl flex items-center justify-center gap-2 transition shadow-xl"
          >
            <Navigation size={15} className="text-[#E5B800]" />
            <span>{t.gps}</span>
          </a>
        </div>

        <div className="bg-[#181B26] p-1.5 rounded-2xl border border-[#282E3E] grid grid-cols-2 sm:grid-cols-5 gap-1 text-center">
          <button
            type="button"
            onClick={() => setActiveTab('menu')}
            className={`py-2.5 rounded-xl text-[11px] font-black tracking-wider transition ${
              activeTab === 'menu'
                ? 'bg-[#E5B800] text-[#12141C] shadow-md'
                : 'text-[#828B9E] hover:text-white'
            }`}
          >
            {t.menuTab}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('services')}
            className={`py-2.5 rounded-xl text-[11px] font-black tracking-wider transition ${
              activeTab === 'services'
                ? 'bg-[#E5B800] text-[#12141C] shadow-md'
                : 'text-[#828B9E] hover:text-white'
            }`}
          >
            {t.servicesTab}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('gallery')}
            className={`py-2.5 rounded-xl text-[11px] font-black tracking-wider transition ${
              activeTab === 'gallery'
                ? 'bg-[#E5B800] text-[#12141C] shadow-md'
                : 'text-[#828B9E] hover:text-white'
            }`}
          >
            {t.galleryTab} ({gallery.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('staff')}
            className={`py-2.5 rounded-xl text-[11px] font-black tracking-wider transition ${
              activeTab === 'staff'
                ? 'bg-[#E5B800] text-[#12141C] shadow-md'
                : 'text-[#828B9E] hover:text-white'
            }`}
          >
            {t.staffTab} ({staff.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('events')}
            className={`py-2.5 rounded-xl text-[11px] font-black tracking-wider transition ${
              activeTab === 'events'
                ? 'bg-[#E5B800] text-[#12141C] shadow-md'
                : 'text-[#828B9E] hover:text-white'
            }`}
          >
            {t.eventsTab} ({events.length})
          </button>
        </div>

        {activeTab === 'menu' && (
          <div className="space-y-6">
            <div className="space-y-4">
              <h2 className="text-xs font-serif font-black text-[#E5B800] tracking-widest uppercase">
                {t.tablesHeader}
              </h2>
              {tables.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {tables.map((tbl, idx) => {
                    const formattedTablePrice = formatXAFPrice(tbl.price) || tbl.price;
                    return (
                      <div
                        key={tbl.id || idx}
                        className="bg-[#181B26] border border-[#282E3E] rounded-3xl overflow-hidden shadow-xl flex flex-col justify-between"
                      >
                        {tbl.image && (
                          <img
                            src={tbl.image}
                            alt={tbl.name}
                            onClick={() => openLightbox(tbl.image, tbl.name)}
                            className="w-full h-36 object-cover cursor-pointer"
                          />
                        )}
                        <div className="p-5 space-y-4 flex-1 flex flex-col justify-between">
                          <div>
                            <h3 className="text-sm font-serif font-black text-white">{tbl.name}</h3>
                            {tbl.capacity && (
                              <span className="text-[10px] text-[#E5B800] font-bold block mt-0.5">
                                {tbl.capacity}
                              </span>
                            )}
                            <p className="text-[10px] text-[#828B9E] mt-1">{tbl.desc}</p>
                          </div>
                          <div className="pt-2 border-t border-[#282E3E] flex items-center justify-between">
                            <div>
                              <span className="text-[9px] uppercase text-[#828B9E] block">
                                {t.minSpend}
                              </span>
                              <span className="text-sm font-black text-[#E5B800]">
                                {formattedTablePrice}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleOpenBooking(tbl.name, formattedTablePrice)}
                              className="bg-[#E5B800] hover:bg-[#d4a800] text-[#12141C] font-black text-xs px-4 py-2.5 rounded-xl uppercase tracking-wider transition shadow-lg"
                            >
                              {t.reserveBtn}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="bg-[#181B26] border border-[#282E3E] rounded-3xl p-6 text-center">
                  <p className="text-xs text-[#828B9E]">{t.noTables}</p>
                </div>
              )}
            </div>

            <div className="space-y-4 pt-4">
              <h2 className="text-xs font-serif font-black text-[#E5B800] tracking-widest uppercase">
                PUBLISHED BOTTLES & DRINKS ({drinks.length})
              </h2>
              {drinks.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {drinks.map((d, i) => {
                    const bottleImg = d.image || d.photoUrl || '';
                    return (
                      <div
                        key={d.id || i}
                        className="bg-[#181B26] border border-[#282E3E] rounded-2xl p-3.5 flex items-center justify-between shadow-lg"
                      >
                        <div className="flex items-center gap-3">
                          {bottleImg ? (
                            <img
                              src={bottleImg}
                              alt={d.name || 'Bottle'}
                              onClick={() => openLightbox(bottleImg, d.name)}
                              className="w-12 h-12 rounded-xl object-cover cursor-pointer"
                            />
                          ) : (
                            <div className="w-12 h-12 rounded-xl bg-[#12141C] flex items-center justify-center font-bold text-xs text-[#E5B800]">
                              🍾
                            </div>
                          )}
                          <div>
                            <h4 className="text-xs font-bold text-white">{d.name}</h4>
                            <span className="text-[10px] text-[#828B9E] uppercase">
                              {d.category}
                            </span>
                          </div>
                        </div>
                        <span className="text-xs font-black text-[#E5B800]">
                          {formatXAFPrice(d.price) || d.price}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-[#828B9E] text-center py-6">
                  No bottles or drinks published yet.
                </p>
              )}
            </div>
          </div>
        )}

        {activeTab === 'services' && (
          <div className="space-y-4">
            <h2 className="text-xs font-serif font-black text-[#E5B800] tracking-widest uppercase">
              SPECIAL VIP SERVICES ({services.length})
            </h2>
            {services.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {services.map((s, i) => (
                  <div
                    key={s.id || i}
                    className="bg-[#181B26] border border-[#282E3E] rounded-2xl p-4 flex justify-between items-start shadow-lg"
                  >
                    <div>
                      <h3 className="text-xs font-bold text-white">{s.name}</h3>
                      <p className="text-[10px] text-[#828B9E] mt-0.5">{s.description}</p>
                    </div>
                    <span className="text-xs font-black text-[#E5B800]">
                      {formatXAFPrice(s.price) || s.price}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#828B9E] text-center py-12">
                No special services added yet.
              </p>
            )}
          </div>
        )}

        {activeTab === 'gallery' && (
          <div className="space-y-4">
            <h2 className="text-xs font-serif font-black text-[#E5B800] tracking-widest uppercase">
              CLUB PHOTO GALLERY ({gallery.length})
            </h2>
            {gallery.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {gallery.map((g, idx) => (
                  <div
                    key={g.id || idx}
                    className="bg-[#181B26] border border-[#282E3E] rounded-2xl overflow-hidden shadow-lg"
                  >
                    <img
                      src={g.url}
                      alt={g.caption || 'Gallery'}
                      onClick={() => openLightbox(g.url, g.caption || 'Gallery Photo')}
                      className="w-full h-32 object-cover cursor-pointer"
                    />
                    {g.caption && (
                      <p className="text-[10px] p-2 text-white truncate font-bold">{g.caption}</p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#828B9E] text-center py-16">
                No gallery photos uploaded yet.
              </p>
            )}
          </div>
        )}

        {activeTab === 'staff' && (
          <div className="space-y-4">
            <h2 className="text-xs font-serif font-black text-[#E5B800] tracking-widest uppercase">
              MEET OUR STAFF & MANAGEMENT ({staff.length})
            </h2>
            {staff.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {staff.map((st, idx) => {
                  const staffImg = st.photo || DEFAULT_STAFF_IMAGE;
                  return (
                    <div
                      key={st.id || idx}
                      className="bg-[#181B26] border border-[#282E3E] rounded-2xl p-4 flex items-center gap-3 shadow-lg"
                    >
                      <img
                        src={staffImg}
                        alt={st.name}
                        onClick={() =>
                          openLightbox(staffImg, `${st.name}${st.role ? ` — ${st.role}` : ''}`)
                        }
                        className="w-14 h-14 rounded-2xl object-cover border border-[#E5B800]/40 cursor-pointer"
                      />
                      <div>
                        <h3 className="text-xs font-bold text-white">{st.name}</h3>
                        <p className="text-[10px] text-[#E5B800] font-semibold mt-0.5">
                          {st.role}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-[#828B9E] text-center py-16">
                No staff members added yet.
              </p>
            )}
          </div>
        )}

        {activeTab === 'events' && (
          <div className="space-y-4">
            <h2 className="text-xs font-serif font-black text-[#E5B800] tracking-widest uppercase">
              UPCOMING EVENTS ({events.length})
            </h2>
            {events.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {events.map((ev, idx) => (
                  <div
                    key={ev.id || idx}
                    className="bg-[#181B26] border border-[#282E3E] rounded-2xl p-4 space-y-1 shadow-lg"
                  >
                    <div className="flex justify-between items-start">
                      <h3 className="text-xs font-bold text-white">{ev.title}</h3>
                      {ev.price && (
                        <span className="text-xs font-black text-[#E5B800]">
                          {formatXAFPrice(ev.price) || ev.price}
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-[#828B9E]">
                      📅 Date: <span className="text-white font-semibold">{ev.date}</span>
                    </p>
                    {ev.dj && (
                      <p className="text-[10px] text-[#828B9E]">
                        🎤 DJ / Artist:{' '}
                        <span className="text-[#E5B800] font-bold">{ev.dj}</span>
                      </p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#828B9E] text-center py-16">No events added yet.</p>
            )}
          </div>
        )}

        {/* REVIEWS SECTION */}
        <div className="bg-[#181B26] border border-[#282E3E] rounded-3xl p-6 space-y-6 shadow-xl mt-8">
          <div className="flex justify-between items-center border-b border-[#282E3E] pb-4">
            <div>
              <h2 className="text-xs font-serif font-black text-[#E5B800] tracking-widest uppercase">
                {t.reviewsHeader}
              </h2>
              <p className="text-[10px] text-[#828B9E] mt-0.5">
                Real feedback from verified Cameroonian partygoers
              </p>
            </div>
            <div className="flex items-center gap-1.5 bg-[#12141C] px-3 py-1.5 rounded-xl border border-[#282E3E]">
              <Star size={14} className="text-[#E5B800] fill-[#E5B800]" />
              <span className="text-xs font-black text-white">{averageRating} / 5.0</span>
            </div>
          </div>

          <div className="space-y-3">
            {reviews.map((rev) => (
              <div
                key={rev.id}
                className="bg-[#12141C] border border-[#282E3E] rounded-2xl p-4 space-y-2"
              >
                <div className="flex justify-between items-center">
                  <span className="text-xs font-black text-white">
                    {rev.author || 'Guest'}
                  </span>
                  <div className="flex items-center gap-1">
                    {[...Array(Number(rev.rating || 5))].map((_, i) => (
                      <Star key={i} size={10} className="text-[#E5B800] fill-[#E5B800]" />
                    ))}
                    <span className="text-[10px] text-[#828B9E] ml-2">{rev.date}</span>
                  </div>
                </div>
                <p className="text-xs text-[#9DA4B4]">{rev.comment}</p>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddReview} className="space-y-3 pt-4 border-t border-[#282E3E] text-xs">
            <h3 className="font-serif font-black text-white text-xs">{t.writeReview}</h3>
            <div className="flex gap-3">
              <select
                value={newReviewRating}
                onChange={(e) => setNewReviewRating(e.target.value)}
                className="bg-[#12141C] border border-[#282E3E] rounded-xl p-3 text-white focus:outline-none focus:border-[#E5B800]"
              >
                <option value="5">⭐⭐⭐⭐⭐ (5/5)</option>
                <option value="4">⭐⭐⭐⭐ (4/5)</option>
                <option value="3">⭐⭐⭐ (3/5)</option>
                <option value="2">⭐⭐ (2/5)</option>
                <option value="1">⭐ (1/5)</option>
              </select>
              <input
                type="text"
                required
                placeholder="Share your nightlife experience..."
                value={newReviewText}
                onChange={(e) => setNewReviewText(e.target.value)}
                className="flex-1 bg-[#12141C] border border-[#282E3E] rounded-xl p-3 text-white focus:outline-none focus:border-[#E5B800]"
              />
            </div>
            <button
              type="submit"
              className="w-full bg-[#E5B800] hover:bg-[#d4a800] text-[#12141C] font-black text-xs py-3 rounded-xl uppercase tracking-wider transition shadow-lg"
            >
              {t.submitReview}
            </button>
          </form>
        </div>
      </main>

      {/* FULL PHOTO VIEWER LIGHTBOX MODAL */}
      {lightboxPhoto && (
        <div
          onClick={() => setLightboxPhoto(null)}
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#181B26] border border-[#282E3E] rounded-3xl p-4 w-full max-w-2xl space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#282E3E] pb-2.5">
              <span className="text-xs font-bold text-white truncate">
                {lightboxPhoto.caption || 'Photo Preview'}
              </span>
              <button
                type="button"
                onClick={() => setLightboxPhoto(null)}
                className="p-1.5 bg-[#111319] border border-[#282E3E] text-[#E5B800] rounded-xl hover:text-white transition flex items-center gap-1 text-xs font-bold"
              >
                <X size={16} />
                <span>{t.close}</span>
              </button>
            </div>
            <div className="max-h-[75vh] flex items-center justify-center overflow-hidden rounded-2xl bg-[#111319]">
              <img
                src={lightboxPhoto.url}
                alt={lightboxPhoto.caption || 'Full view'}
                className="max-h-[72vh] w-auto max-w-full object-contain"
              />
            </div>
          </div>
        </div>
      )}

      {/* TABLE RESERVATION MODAL */}
      {isModalOpen && selectedTable && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#181B26] border border-[#282E3E] rounded-3xl p-6 w-full max-w-sm space-y-4 shadow-2xl">
            <div className="flex justify-between items-center border-b border-[#282E3E] pb-3">
              <span className="text-[10px] text-[#E5B800] uppercase font-bold">
                VVIP Table Booking
              </span>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-[#828B9E] hover:text-white"
              >
                <X size={18} />
              </button>
            </div>
            <div className="flex justify-between items-center">
              <h3 className="text-base font-serif font-black text-white">{selectedTable.name}</h3>
              <span className="text-base font-black text-[#E5B800]">{selectedTable.price}</span>
            </div>
            <form onSubmit={handleConfirmReservation} className="space-y-3 text-xs">
              <div>
                <label className="text-[10px] font-bold text-[#828B9E] uppercase block mb-1">
                  Guests
                </label>
                <select
                  value={guestCount}
                  onChange={(e) => setGuestCount(e.target.value)}
                  className="w-full bg-[#12141C] border border-[#282E3E] rounded-xl p-3 text-white focus:outline-none focus:border-[#E5B800]"
                >
                  <option value="2-4 Guests">2-4 Guests</option>
                  <option value="4-6 Guests">4-6 Guests</option>
                  <option value="8-10 Guests">8-10 Guests (VVIP Booth)</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-bold text-[#828B9E] uppercase block mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    required
                    value={bookingDate}
                    onChange={(e) => setBookingDate(e.target.value)}
                    className="w-full bg-[#12141C] border border-[#282E3E] rounded-xl p-3 text-white focus:outline-none focus:border-[#E5B800]"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-[#828B9E] uppercase block mb-1">
                    Time
                  </label>
                  <input
                    type="time"
                    required
                    value={bookingTime}
                    onChange={(e) => setBookingTime(e.target.value)}
                    className="w-full bg-[#12141C] border border-[#282E3E] rounded-xl p-3 text-white focus:outline-none focus:border-[#E5B800]"
                  />
                </div>
              </div>
              <div className="pt-2 border-t border-[#282E3E] flex justify-between items-center">
                <span className="text-[9px] uppercase text-[#828B9E] font-bold">
                  Minimum Spend:
                </span>
                <span className="text-base font-black text-[#E5B800]">{selectedTable.price}</span>
              </div>
              <button
                type="submit"
                className="w-full bg-[#E5B800] hover:bg-[#d4a800] text-[#12141C] font-black text-xs py-3 rounded-xl uppercase tracking-wider transition shadow-lg"
              >
                {t.confirmBooking}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function VenueDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#111319] text-white flex items-center justify-center text-xs font-bold">
          Loading Venue...
        </div>
      }
    >
      <VenueDetailContent />
    </Suspense>
  );
}