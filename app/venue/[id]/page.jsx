'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { MapPin, Navigation, ChevronLeft, ShieldCheck, X, Star } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  normalizeVenueId,
  fetchMergedVenues,
  fetchVenueItems,
  syncReservationToSupabase,
} from '@/lib/camernightsSync';

function buildUniquePassCode({ bookingId, guestName, tableName, date, time }) {
  const cleanName = (guestName || 'VIPGUEST')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 10) || 'VIPGUEST';
  const cleanTable = (tableName || 'TABLE')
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
  const rawVenueId = String(params?.id || '1');
  const venueId = normalizeVenueId(rawVenueId);

  const [lang, setLang] = useState('EN');
  const [venue, setVenue] = useState(null);
  const [activeTab, setActiveTab] = useState('menu');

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

  useEffect(() => {
    const savedLang = localStorage.getItem('camernights_lang');
    if (savedLang) setLang(savedLang);

    loadVenueData();

    const handleStorageChange = () => loadVenueData();
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [venueId]);

  const loadVenueData = async () => {
    const savedVenues = JSON.parse(localStorage.getItem('camernights_registered_venues') || '[]');
    const mergedVenues = await fetchMergedVenues(savedVenues);

    let foundVenue =
      mergedVenues.find(
        (v) =>
          normalizeVenueId(v.id, v.name) === venueId ||
          String(v.id) === rawVenueId
      ) || null;

    const savedAdmin = localStorage.getItem('camernights_admin_profile');
    let adminProfilePic = '';
    if (savedAdmin) {
      const admin = JSON.parse(savedAdmin);
      const adminScope = normalizeVenueId(admin.venueId || admin.id, admin.venueName);
      const matchesAdmin =
        adminScope === venueId ||
        (foundVenue && admin.venueName && foundVenue.name?.toLowerCase() === admin.venueName.toLowerCase());

      if (matchesAdmin) {
        adminProfilePic = admin.heroImage || admin.profilePic || admin.image || '';
        if (!foundVenue) foundVenue = {};
        if (admin.venueName) foundVenue.name = admin.venueName;
        if (admin.venueCity || admin.city) {
          foundVenue.location = `${admin.venueCity || admin.city} Centre, ${admin.venueCity || admin.city}`;
        }
      }
    }

    if (!foundVenue) {
      foundVenue = {
        id: venueId,
        name: venueId === '1' ? 'LE CHATEAU CLUB' : 'VIP VENUE',
        location: 'Buea Centre, Cameroon',
        category: 'CLUBS & NIGHTLIFE',
        image: 'https://images.unsplash.com/photo-1566737236500-c8ac43014a67?auto=format&fit=crop&q=80&w=1000',
      };
    }

    foundVenue = {
      ...foundVenue,
      id: venueId,
      image:
        adminProfilePic ||
        foundVenue.image ||
        'https://images.unsplash.com/photo-1566737236500-c8ac43014a67?auto=format&fit=crop&q=80&w=1000',
    };
    setVenue(foundVenue);

    const localTables = JSON.parse(localStorage.getItem(`camernights_tables_${venueId}`) || '[]');
    const drinksRaw =
      venueId === '1'
        ? localStorage.getItem('camernights_chateau_drinks') || localStorage.getItem(`camernights_drinks_${venueId}`) || '[]'
        : localStorage.getItem(`camernights_drinks_${venueId}`) || '[]';
    const servicesRaw =
      venueId === '1'
        ? localStorage.getItem('camernights_chateau_services') ||
          localStorage.getItem(`camernights_services_${venueId}`) ||
          '[]'
        : localStorage.getItem(`camernights_services_${venueId}`) || '[]';
    const localDrinks = JSON.parse(drinksRaw);
    const localServices = JSON.parse(servicesRaw);
    const localGallery = JSON.parse(localStorage.getItem(`camernights_gallery_${venueId}`) || '[]');
    const localStaff = JSON.parse(localStorage.getItem(`camernights_staff_${venueId}`) || '[]');
    const localEvents = JSON.parse(localStorage.getItem(`camernights_events_${venueId}`) || '[]');
    const localReviews = JSON.parse(localStorage.getItem(`camernights_reviews_${venueId}`) || '[]');

    setTables(localTables);
    setDrinks(localDrinks);
    setServices(localServices);
    setGallery(localGallery);
    setEvents(localEvents);
    setReviews(localReviews);
    setStaff(
      localStaff.map((s) => ({
        ...s,
        photo:
          s.photo ||
          s.photoUrl ||
          s.image ||
          'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=400',
      }))
    );

    const [
      syncedTables,
      syncedDrinks,
      syncedServices,
      syncedGallery,
      syncedStaff,
      syncedEvents,
    ] = await Promise.all([
      fetchVenueItems(venueId, 'tables', localTables),
      fetchVenueItems(venueId, 'drinks', localDrinks),
      fetchVenueItems(venueId, 'services', localServices),
      fetchVenueItems(venueId, 'gallery', localGallery),
      fetchVenueItems(venueId, 'staff', localStaff),
      fetchVenueItems(venueId, 'events', localEvents),
    ]);

    setTables(syncedTables);
    localStorage.setItem(`camernights_tables_${venueId}`, JSON.stringify(syncedTables));

    setDrinks(syncedDrinks);
    setServices(syncedServices);
    setGallery(syncedGallery);
    localStorage.setItem(`camernights_gallery_${venueId}`, JSON.stringify(syncedGallery));

    const normalizedStaff = syncedStaff.map((s) => ({
      ...s,
      photo:
        s.photo ||
        s.photoUrl ||
        s.image ||
        'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=400',
    }));
    setStaff(normalizedStaff);
    localStorage.setItem(`camernights_staff_${venueId}`, JSON.stringify(normalizedStaff));

    setEvents(syncedEvents);
    localStorage.setItem(`camernights_events_${venueId}`, JSON.stringify(syncedEvents));
  };

  const handleOpenBooking = (tableName, tablePrice) => {
    const userProfile = localStorage.getItem('camernights_user_profile');
    if (!userProfile) {
      alert(
        lang === 'EN'
          ? 'Please log in or sign up before reserving VIP tables!'
          : 'Veuillez vous connecter ou vous inscrire avant de réserver des tables VIP !'
      );
      router.push('/auth?role=user');
      return;
    }
    setSelectedTable({ name: tableName, price: tablePrice });
    setIsModalOpen(true);
  };

  const handleConfirmReservation = async (e) => {
    e.preventDefault();
    const userProfile = JSON.parse(localStorage.getItem('camernights_user_profile') || '{}');
    const guestName = userProfile.fullName || userProfile.name || 'VIP Partygoer';
    const userEmail = userProfile.email || '';
    const bookingId = `RES-${Math.floor(1000 + Math.random() * 9000)}`;
    const chosenDate = bookingDate || 'Today';
    const chosenTime = bookingTime || '22:00';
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
      price: selectedTable.price,
      status: 'Pending',
      createdAt: new Date().toISOString(),
    };

    const existingBookings = JSON.parse(localStorage.getItem('camernights_admin_bookings') || '[]');
    const updatedBookings = [newBooking, ...existingBookings];
    localStorage.setItem('camernights_admin_bookings', JSON.stringify(updatedBookings));

    if (userEmail) {
      const userKey = userEmail.toLowerCase();
      const userBookingsKey = `camernights_user_bookings_${userKey}`;
      const existingUserBookings = JSON.parse(localStorage.getItem(userBookingsKey) || '[]');
      localStorage.setItem(userBookingsKey, JSON.stringify([newBooking, ...existingUserBookings]));
    } else {
      const fallbackUserBookings = JSON.parse(localStorage.getItem('camernights_user_bookings') || '[]');
      localStorage.setItem('camernights_user_bookings', JSON.stringify([newBooking, ...fallbackUserBookings]));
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

  const handleAddReview = (e) => {
    e.preventDefault();
    if (!newReviewText.trim()) return;
    const userProfile = JSON.parse(localStorage.getItem('camernights_user_profile') || '{}');
    const newReview = {
      id: Date.now(),
      author: userProfile.fullName || userProfile.name || userProfile.email || 'Anonymous Partygoer',
      rating: Number(newReviewRating),
      comment: newReviewText,
      date: new Date().toISOString().split('T')[0],
    };
    const updatedReviews = [newReview, ...reviews];
    setReviews(updatedReviews);
    localStorage.setItem(`camernights_reviews_${venueId}`, JSON.stringify(updatedReviews));
    setNewReviewText('');
    alert(lang === 'EN' ? 'Review published successfully!' : 'Avis publié avec succès !');
  };

  if (!venue) return null;

  const averageRating =
    reviews.length > 0 ? (reviews.reduce((acc, r) => acc + r.rating, 0) / reviews.length).toFixed(1) : '5.0';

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
        <img src={venue.image} alt={venue.name} className="w-full h-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#111319] via-black/40 to-transparent" />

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

        <div className="absolute bottom-6 left-6 right-6 space-y-1">
          <div className="flex items-center gap-3">
            <span className="text-[10px] font-extrabold text-[#E5B800] tracking-widest uppercase">
              {venue.category || 'PREMIUM CLUB'}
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
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(venue.name + ' ' + venue.location)}`}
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
              activeTab === 'menu' ? 'bg-[#E5B800] text-[#12141C] shadow-md' : 'text-[#828B9E] hover:text-white'
            }`}
          >
            {t.menuTab}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('services')}
            className={`py-2.5 rounded-xl text-[11px] font-black tracking-wider transition ${
              activeTab === 'services' ? 'bg-[#E5B800] text-[#12141C] shadow-md' : 'text-[#828B9E] hover:text-white'
            }`}
          >
            {t.servicesTab}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('gallery')}
            className={`py-2.5 rounded-xl text-[11px] font-black tracking-wider transition ${
              activeTab === 'gallery' ? 'bg-[#E5B800] text-[#12141C] shadow-md' : 'text-[#828B9E] hover:text-white'
            }`}
          >
            {t.galleryTab} ({gallery.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('staff')}
            className={`py-2.5 rounded-xl text-[11px] font-black tracking-wider transition ${
              activeTab === 'staff' ? 'bg-[#E5B800] text-[#12141C] shadow-md' : 'text-[#828B9E] hover:text-white'
            }`}
          >
            {t.staffTab} ({staff.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('events')}
            className={`py-2.5 rounded-xl text-[11px] font-black tracking-wider transition ${
              activeTab === 'events' ? 'bg-[#E5B800] text-[#12141C] shadow-md' : 'text-[#828B9E] hover:text-white'
            }`}
          >
            {t.eventsTab} ({events.length})
          </button>
        </div>

        {activeTab === 'menu' && (
          <div className="space-y-6">
            <div className="space-y-4">
              <h2 className="text-xs font-serif font-black text-[#E5B800] tracking-widest uppercase">{t.tablesHeader}</h2>
              {tables.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {tables.map((tbl, idx) => (
                    <div
                      key={tbl.id || idx}
                      className="bg-[#181B26] border border-[#282E3E] rounded-3xl p-5 space-y-4 shadow-xl flex flex-col justify-between"
                    >
                      <div>
                        <h3 className="text-sm font-serif font-black text-white">{tbl.name}</h3>
                        <p className="text-[10px] text-[#828B9E] mt-1">{tbl.desc}</p>
                      </div>
                      <div className="pt-2 border-t border-[#282E3E] flex items-center justify-between">
                        <div>
                          <span className="text-[9px] uppercase text-[#828B9E] block">{t.minSpend}</span>
                          <span className="text-sm font-black text-[#E5B800]">{tbl.price}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleOpenBooking(tbl.name, tbl.price)}
                          className="bg-[#E5B800] hover:bg-[#d4a800] text-[#12141C] font-black text-xs px-4 py-2.5 rounded-xl uppercase tracking-wider transition shadow-lg"
                        >
                          {t.reserveBtn}
                        </button>
                      </div>
                    </div>
                  ))}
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
                  {drinks.map((d, i) => (
                    <div
                      key={d.id || i}
                      className="bg-[#181B26] border border-[#282E3E] rounded-2xl p-3.5 flex items-center justify-between shadow-lg"
                    >
                      <div className="flex items-center gap-3">
                        {d.image || d.photoUrl ? (
                          <img src={d.image || d.photoUrl} alt="Bottle" className="w-12 h-12 rounded-xl object-cover" />
                        ) : (
                          <div className="w-12 h-12 rounded-xl bg-[#12141C] flex items-center justify-center font-bold text-xs text-[#E5B800]">
                            🍾
                          </div>
                        )}
                        <div>
                          <h4 className="text-xs font-bold text-white">{d.name}</h4>
                          <span className="text-[10px] text-[#828B9E] uppercase">{d.category}</span>
                        </div>
                      </div>
                      <span className="text-xs font-black text-[#E5B800]">{d.price}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#828B9E] text-center py-6">No bottles or drinks published yet.</p>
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
                    <span className="text-xs font-black text-[#E5B800]">{s.price}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#828B9E] text-center py-12">No special services added yet.</p>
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
                    <img src={g.url} alt="Gallery" className="w-full h-32 object-cover" />
                    {g.caption && <p className="text-[10px] p-2 text-white truncate font-bold">{g.caption}</p>}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#828B9E] text-center py-16">No gallery photos uploaded yet.</p>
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
                {staff.map((st, idx) => (
                  <div
                    key={st.id || idx}
                    className="bg-[#181B26] border border-[#282E3E] rounded-2xl p-4 flex items-center gap-3 shadow-lg"
                  >
                    <img
                      src={st.photo}
                      alt={st.name}
                      className="w-14 h-14 rounded-2xl object-cover border border-[#E5B800]/40"
                    />
                    <div>
                      <h3 className="text-xs font-bold text-white">{st.name}</h3>
                      <p className="text-[10px] text-[#E5B800] font-semibold mt-0.5">{st.role}</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#828B9E] text-center py-16">No staff members added yet.</p>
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
                      <span className="text-xs font-black text-[#E5B800]">{ev.price}</span>
                    </div>
                    <p className="text-[10px] text-[#828B9E]">
                      📅 Date: <span className="text-white font-semibold">{ev.date}</span>
                    </p>
                    {ev.dj && (
                      <p className="text-[10px] text-[#828B9E]">
                        🎤 DJ / Artist: <span className="text-[#E5B800] font-bold">{ev.dj}</span>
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

        <div className="bg-[#181B26] border border-[#282E3E] rounded-3xl p-6 space-y-6 shadow-xl mt-8">
          <div className="flex justify-between items-center border-b border-[#282E3E] pb-4">
            <div>
              <h2 className="text-xs font-serif font-black text-[#E5B800] tracking-widest uppercase">
                {t.reviewsHeader}
              </h2>
              <p className="text-[10px] text-[#828B9E] mt-0.5">Real feedback from verified Cameroonian partygoers</p>
            </div>
            <div className="flex items-center gap-1.5 bg-[#12141C] px-3 py-1.5 rounded-xl border border-[#282E3E]">
              <Star size={14} className="text-[#E5B800] fill-[#E5B800]" />
              <span className="text-xs font-black text-white">
                {averageRating} / 5.0
              </span>
            </div>
          </div>

          <div className="space-y-3">
            {reviews.map((rev) => (
              <div key={rev.id} className="bg-[#12141C] border border-[#282E3E] rounded-2xl p-4 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-black text-white">{rev.author}</span>
                  <div className="flex items-center gap-1">
                    {[...Array(rev.rating)].map((_, i) => (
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

      {isModalOpen && selectedTable && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#181B26] border border-[#282E3E] rounded-3xl p-6 w-full max-w-sm space-y-4 shadow-2xl">
            <div className="flex justify-between items-center border-b border-[#282E3E] pb-3">
              <span className="text-[10px] text-[#E5B800] uppercase font-bold">VVIP Table Booking</span>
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
                <label className="text-[10px] font-bold text-[#828B9E] uppercase block mb-1">Guests</label>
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
                  <label className="text-[10px] font-bold text-[#828B9E] uppercase block mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={bookingDate}
                    onChange={(e) => setBookingDate(e.target.value)}
                    className="w-full bg-[#12141C] border border-[#282E3E] rounded-xl p-3 text-white focus:outline-none focus:border-[#E5B800]"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-[#828B9E] uppercase block mb-1">Time</label>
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
                <span className="text-[9px] uppercase text-[#828B9E] font-bold">Minimum Spend:</span>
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