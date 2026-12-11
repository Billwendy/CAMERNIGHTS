'use client';

import React, { useState, useEffect } from 'react';
import {
  Shield,
  Building,
  Users,
  Calendar,
  DollarSign,
  CheckCircle2,
  XCircle,
  Bell,
  Trash2,
  Image as ImageIcon,
  Upload,
  LogOut,
  Sparkles,
  QrCode,
  Radio,
  MapPin,
  ArrowLeft,
  Table2,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import {
  normalizeVenueId,
  fetchMergedReservations,
  syncReservationToSupabase,
  syncVenueToSupabase,
  fetchVenueItems,
  syncVenueItemsToSupabase,
} from '@/lib/camernightsSync';

function getVenueScopeId(admin) {
  if (!admin) return '1';
  return normalizeVenueId(admin.venueId || admin.id, admin.venueName);
}

export default function AdminPage() {
  const router = useRouter();
  const [lang, setLang] = useState('EN');
  const [adminProfile, setAdminProfile] = useState(null);
  const [venueScopeId, setVenueScopeId] = useState('1');
  const [bookings, setBookings] = useState([]);
  const [activeTab, setActiveTab] = useState('dashboard');

  // Venue-specific Tables State
  const [venueTables, setVenueTables] = useState([]);
  const [tableName, setTableName] = useState('');
  const [tablePrice, setTablePrice] = useState('');
  const [tableDesc, setTableDesc] = useState('');
  const [tableCapacity, setTableCapacity] = useState('4-6 Guests');

  // Menu, Services, Gallery, Staff & Events State
  const [venueDrinks, setVenueDrinks] = useState([]);
  const [drinkName, setDrinkName] = useState('');
  const [drinkCategory, setDrinkCategory] = useState('SPIRITS');
  const [drinkPrice, setDrinkPrice] = useState('');
  const [drinkUnit, setDrinkUnit] = useState('Bottle');
  const [drinkDesc, setDrinkDesc] = useState('');
  const [drinkImage, setDrinkImage] = useState('');

  const [venueServices, setVenueServices] = useState([]);
  const [serviceName, setServiceName] = useState('');
  const [servicePrice, setServicePrice] = useState('');
  const [serviceDesc, setServiceDesc] = useState('');

  const [venueGallery, setVenueGallery] = useState([]);
  const [galleryFile, setGalleryFile] = useState(null);
  const [galleryCaption, setGalleryCaption] = useState('');

  const [venueStaff, setVenueStaff] = useState([]);
  const [staffName, setStaffName] = useState('');
  const [staffRole, setStaffRole] = useState('');
  const [staffPhoto, setStaffPhoto] = useState('');

  // Events State
  const [venueEvents, setVenueEvents] = useState([]);
  const [eventTitle, setEventTitle] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [eventDj, setEventDj] = useState('');
  const [eventPrice, setEventPrice] = useState('');

  // Door Security QR Scanner & Floor Plan Status
  const [scanCodeInput, setScanCodeInput] = useState('');
  const [scanResult, setScanResult] = useState(null);
  const [floorTables, setFloorTables] = useState([]);

  // Club Profile Picture Sync Update
  const [clubProfileImage, setClubProfileImage] = useState('');

  const compressImage = (file, callback, maxWidth = 300, maxHeight = 300) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target.result;
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > maxWidth) {
            height *= maxWidth / width;
            width = maxWidth;
          }
        } else {
          if (height > maxHeight) {
            width *= maxHeight / height;
            height = maxHeight;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.7);
        callback(compressedDataUrl);
      };
    };
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    const savedLang = localStorage.getItem('camernights_lang');
    if (savedLang) setLang(savedLang);

    const savedAdmin = localStorage.getItem('camernights_admin_profile');
    if (!savedAdmin) {
      router.push('/auth?role=admin');
      return;
    }
    const parsedAdmin = JSON.parse(savedAdmin);
    if (!parsedAdmin.isLoggedIn) {
      router.push('/auth?role=admin');
      return;
    }
    const scopeId = getVenueScopeId(parsedAdmin);
    setAdminProfile(parsedAdmin);
    setVenueScopeId(scopeId);
    setClubProfileImage(parsedAdmin.image || parsedAdmin.heroImage || parsedAdmin.profilePic || '');
    loadAdminData(parsedAdmin, scopeId);
  }, [router]);

  const isBookingForCurrentVenue = (booking, admin, scopeId) => {
    if (!booking) return false;
    if (booking.venueId !== undefined && booking.venueId !== null) {
      return normalizeVenueId(booking.venueId, booking.venueName) === String(scopeId);
    }
    const bookingVenue = (booking.venueName || '').trim().toLowerCase();
    const adminVenue = (admin?.venueName || '').trim().toLowerCase();
    if (!bookingVenue) return scopeId === '1';
    if (adminVenue) return bookingVenue === adminVenue;
    return scopeId === '1';
  };

  const loadAdminData = async (admin, scopeId) => {
    const allBookings = JSON.parse(localStorage.getItem('camernights_admin_bookings') || '[]');
    const scopedBookings = allBookings.filter((b) => isBookingForCurrentVenue(b, admin, scopeId));
    setBookings(scopedBookings);

    const mergedBookings = await fetchMergedReservations(scopedBookings, { venueId: scopeId });
    const filteredMerged = mergedBookings.filter((b) => isBookingForCurrentVenue(b, admin, scopeId));
    setBookings(filteredMerged);

    const drinksKey =
      scopeId === '1' && localStorage.getItem('camernights_chateau_drinks')
        ? 'camernights_chateau_drinks'
        : `camernights_drinks_${scopeId}`;
    const servicesKey =
      scopeId === '1' && localStorage.getItem('camernights_chateau_services')
        ? 'camernights_chateau_services'
        : `camernights_services_${scopeId}`;

    const localTables = JSON.parse(localStorage.getItem(`camernights_tables_${scopeId}`) || '[]');
    const localDrinks = JSON.parse(localStorage.getItem(drinksKey) || '[]');
    const localServices = JSON.parse(localStorage.getItem(servicesKey) || '[]');
    const localGallery = JSON.parse(localStorage.getItem(`camernights_gallery_${scopeId}`) || '[]');
    const localStaff = JSON.parse(localStorage.getItem(`camernights_staff_${scopeId}`) || '[]');
    const localEvents = JSON.parse(localStorage.getItem(`camernights_events_${scopeId}`) || '[]');
    const localFloor = JSON.parse(localStorage.getItem(`camernights_floortables_${scopeId}`) || '[]');

    setVenueTables(localTables);
    setVenueDrinks(localDrinks);
    setVenueServices(localServices);
    setVenueGallery(localGallery);
    setVenueStaff(localStaff);
    setVenueEvents(localEvents);
    setFloorTables(localFloor);

    const [
      syncedTables,
      syncedDrinks,
      syncedServices,
      syncedGallery,
      syncedStaff,
      syncedEvents,
      syncedFloor,
    ] = await Promise.all([
      fetchVenueItems(scopeId, 'tables', localTables),
      fetchVenueItems(scopeId, 'drinks', localDrinks),
      fetchVenueItems(scopeId, 'services', localServices),
      fetchVenueItems(scopeId, 'gallery', localGallery),
      fetchVenueItems(scopeId, 'staff', localStaff),
      fetchVenueItems(scopeId, 'events', localEvents),
      fetchVenueItems(scopeId, 'floortables', localFloor),
    ]);

    setVenueTables(syncedTables);
    localStorage.setItem(`camernights_tables_${scopeId}`, JSON.stringify(syncedTables));

    setVenueDrinks(syncedDrinks);
    localStorage.setItem(drinksKey, JSON.stringify(syncedDrinks));

    setVenueServices(syncedServices);
    localStorage.setItem(servicesKey, JSON.stringify(syncedServices));

    setVenueGallery(syncedGallery);
    localStorage.setItem(`camernights_gallery_${scopeId}`, JSON.stringify(syncedGallery));

    setVenueStaff(syncedStaff);
    localStorage.setItem(`camernights_staff_${scopeId}`, JSON.stringify(syncedStaff));

    setVenueEvents(syncedEvents);
    localStorage.setItem(`camernights_events_${scopeId}`, JSON.stringify(syncedEvents));

    setFloorTables(syncedFloor);
    localStorage.setItem(`camernights_floortables_${scopeId}`, JSON.stringify(syncedFloor));
  };

  const handleBackNavigation = () => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back();
    } else {
      router.push('/');
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('camernights_admin_profile');
    router.push('/auth?role=admin');
  };

  const handleUpdateBookingStatus = async (bookingId, newStatus) => {
    const allBookings = JSON.parse(localStorage.getItem('camernights_admin_bookings') || '[]');
    let syncedBooking = null;

    const updatedAll = allBookings.map((b) => {
      if (b.id === bookingId) {
        const updatedBooking = { ...b, status: newStatus };
        syncedBooking = updatedBooking;

        if (b.userEmail) {
          const userKey = b.userEmail.toLowerCase();
          const userBookingsKey = `camernights_user_bookings_${userKey}`;
          const existingUserBookings = JSON.parse(localStorage.getItem(userBookingsKey) || '[]');

          const syncedUserBookings = existingUserBookings.map((ub) =>
            ub.id === bookingId
              ? {
                  ...ub,
                  passCode: ub.passCode || b.passCode,
                  status:
                    newStatus === 'Confirmed' || newStatus === 'Approved'
                      ? 'APPROVED'
                      : newStatus === 'Cancelled'
                      ? 'DECLINED'
                      : newStatus,
                }
              : ub
          );
          localStorage.setItem(userBookingsKey, JSON.stringify(syncedUserBookings));

          const userNotifKey = `camernights_notifications_${userKey}`;
          const existingNotifs = JSON.parse(localStorage.getItem(userNotifKey) || '[]');
          const newNotif = {
            id: Date.now(),
            title: lang === 'FR' ? 'Mise à jour de réservation' : 'Reservation Status Updated',
            message:
              lang === 'FR'
                ? `Votre réservation ${b.tableType} est maintenant : ${newStatus}`
                : `Your reservation for ${b.tableType} status is now: ${newStatus}`,
            time: 'Just now',
            read: false,
          };
          localStorage.setItem(userNotifKey, JSON.stringify([newNotif, ...existingNotifs]));
        }

        return updatedBooking;
      }
      return b;
    });

    if (!syncedBooking) {
      const currentMatch = bookings.find((b) => b.id === bookingId);
      if (currentMatch) {
        syncedBooking = { ...currentMatch, status: newStatus };
        updatedAll.unshift(syncedBooking);
      }
    }

    localStorage.setItem('camernights_admin_bookings', JSON.stringify(updatedAll));
    setBookings((prev) =>
      prev.map((b) => (b.id === bookingId ? { ...b, status: newStatus } : b))
    );

    if (syncedBooking) {
      await syncReservationToSupabase(syncedBooking);
    }

    window.dispatchEvent(new Event('camernights_booking_updated'));
    window.dispatchEvent(new Event('storage'));
  };

  const handleVerifyPass = async (e) => {
    e.preventDefault();
    const code = scanCodeInput.trim().toLowerCase();
    if (!code) return;

    const found = bookings.find(
      (b) => (b.passCode && b.passCode.toLowerCase() === code) || (b.id && b.id.toLowerCase() === code)
    );

    if (!found) {
      setScanResult({
        success: false,
        message: lang === 'FR' ? 'Code de pass invalide ou non approuvé.' : 'Invalid or Unapproved Pass Code.',
      });
      return;
    }

    if (found.status === 'CHECKED IN') {
      setScanResult({
        success: false,
        message: `Already Checked In! Guest: ${found.userName || 'VIP Partygoer'} • Table: ${found.tableType} (${found.date} ${found.time})`,
      });
      return;
    }

    if (found.status !== 'Confirmed' && found.status !== 'Approved') {
      setScanResult({
        success: false,
        message: lang === 'FR' ? 'Code de pass invalide ou non approuvé.' : 'Invalid or Unapproved Pass Code.',
      });
      return;
    }

    await handleUpdateBookingStatus(found.id, 'CHECKED IN');
    setScanResult({
      success: true,
      message: `Pass Verified! Table: ${found.tableType} - Guest: ${found.userName || 'VIP Partygoer'} (${found.date} ${found.time})`,
    });
    setScanCodeInput('');
  };

  const toggleTableStatus = async (tableId) => {
    const updated = floorTables.map((t) =>
      t.id === tableId ? { ...t, status: t.status === 'Available' ? 'Reserved' : 'Available' } : t
    );
    setFloorTables(updated);
    localStorage.setItem(`camernights_floortables_${venueScopeId}`, JSON.stringify(updated));
    await syncVenueItemsToSupabase(venueScopeId, 'floortables', updated, adminProfile?.venueName);
  };

  const handleAddTable = async (e) => {
    e.preventDefault();
    if (!tableName.trim() || !tablePrice.trim()) return;
    const newTable = {
      id: Date.now(),
      name: tableName.trim(),
      price: tablePrice.trim(),
      desc: tableDesc.trim() || 'VIP table reservation at this venue',
      capacity: tableCapacity,
    };
    const updated = [...venueTables, newTable];
    setVenueTables(updated);
    localStorage.setItem(`camernights_tables_${venueScopeId}`, JSON.stringify(updated));
    await syncVenueItemsToSupabase(venueScopeId, 'tables', updated, adminProfile?.venueName);

    const updatedFloor = [
      ...floorTables,
      {
        id: newTable.id,
        name: newTable.name,
        capacity: newTable.capacity,
        status: 'Available',
        minSpend: newTable.price,
      },
    ];
    setFloorTables(updatedFloor);
    localStorage.setItem(`camernights_floortables_${venueScopeId}`, JSON.stringify(updatedFloor));
    await syncVenueItemsToSupabase(venueScopeId, 'floortables', updatedFloor, adminProfile?.venueName);

    setTableName('');
    setTablePrice('');
    setTableDesc('');
    alert(lang === 'EN' ? 'VIP table added for this venue!' : 'Table VIP ajoutée pour ce lieu !');
  };

  const handleDeleteTable = async (id) => {
    const updated = venueTables.filter((tbl) => tbl.id !== id);
    setVenueTables(updated);
    localStorage.setItem(`camernights_tables_${venueScopeId}`, JSON.stringify(updated));
    await syncVenueItemsToSupabase(venueScopeId, 'tables', updated, adminProfile?.venueName);

    const updatedFloor = floorTables.filter((tbl) => tbl.id !== id);
    setFloorTables(updatedFloor);
    localStorage.setItem(`camernights_floortables_${venueScopeId}`, JSON.stringify(updatedFloor));
    await syncVenueItemsToSupabase(venueScopeId, 'floortables', updatedFloor, adminProfile?.venueName);
  };

  const handleUpdateClubImage = async (e) => {
    e.preventDefault();
    if (!clubProfileImage || !adminProfile) return;

    const updatedAdmin = {
      ...adminProfile,
      venueId: venueScopeId,
      image: clubProfileImage,
      heroImage: clubProfileImage,
      profilePic: clubProfileImage,
    };
    setAdminProfile(updatedAdmin);
    localStorage.setItem('camernights_admin_profile', JSON.stringify(updatedAdmin));

    const savedVenues = JSON.parse(localStorage.getItem('camernights_registered_venues') || '[]');
    const venueIndex = savedVenues.findIndex(
      (v) =>
        normalizeVenueId(v.id, v.name) === String(venueScopeId) ||
        (adminProfile.venueName && v.name?.toLowerCase() === adminProfile.venueName.toLowerCase())
    );

    let syncedCard = null;
    if (venueIndex >= 0) {
      savedVenues[venueIndex] = {
        ...savedVenues[venueIndex],
        id: venueScopeId,
        image: clubProfileImage,
      };
      syncedCard = savedVenues[venueIndex];
      localStorage.setItem('camernights_registered_venues', JSON.stringify(savedVenues));
    } else {
      syncedCard = {
        id: venueScopeId,
        ownerEmail: adminProfile.email || '',
        name: adminProfile.venueName || 'VIP VENUE',
        city: adminProfile.city || adminProfile.venueCity || 'Douala',
        location: `${adminProfile.city || adminProfile.venueCity || 'Douala'} Centre`,
        category: 'VERIFIED VIP',
        rating: 5.0,
        minSpend: '25,000 XAF',
        tags: ['VIP Table Service', 'Bottle Service'],
        image: clubProfileImage,
      };
      savedVenues.push(syncedCard);
      localStorage.setItem('camernights_registered_venues', JSON.stringify(savedVenues));
    }

    if (syncedCard) {
      await syncVenueToSupabase(syncedCard);
    }

    window.dispatchEvent(new Event('storage'));
    alert(
      lang === 'FR'
        ? 'Photo de profil du club mise à jour et synchronisée !'
        : 'Club profile picture updated and synced to homepage!'
    );
  };

  const getDrinksStorageKey = () =>
    venueScopeId === '1' && localStorage.getItem('camernights_chateau_drinks')
      ? 'camernights_chateau_drinks'
      : `camernights_drinks_${venueScopeId}`;

  const getServicesStorageKey = () =>
    venueScopeId === '1' && localStorage.getItem('camernights_chateau_services')
      ? 'camernights_chateau_services'
      : `camernights_services_${venueScopeId}`;

  const handleAddDrink = async (e) => {
    e.preventDefault();
    if (!drinkName || !drinkPrice) return;
    const newDrink = {
      id: Date.now(),
      name: drinkName.toUpperCase(),
      category: drinkCategory,
      price: drinkPrice,
      unit: drinkUnit,
      description: drinkDesc,
      image: drinkImage,
    };
    const updated = [newDrink, ...venueDrinks];
    setVenueDrinks(updated);
    localStorage.setItem(getDrinksStorageKey(), JSON.stringify(updated));
    await syncVenueItemsToSupabase(venueScopeId, 'drinks', updated, adminProfile?.venueName);
    setDrinkName('');
    setDrinkPrice('');
    setDrinkDesc('');
    setDrinkImage('');
    alert(lang === 'EN' ? 'Bottle added successfully!' : 'Bouteille ajoutée avec succès !');
  };

  const handleDeleteDrink = async (id) => {
    const updated = venueDrinks.filter((d) => d.id !== id);
    setVenueDrinks(updated);
    localStorage.setItem(getDrinksStorageKey(), JSON.stringify(updated));
    await syncVenueItemsToSupabase(venueScopeId, 'drinks', updated, adminProfile?.venueName);
  };

  const handleAddService = async (e) => {
    e.preventDefault();
    if (!serviceName || !servicePrice) return;
    const newService = {
      id: Date.now(),
      name: serviceName.toUpperCase(),
      price: servicePrice,
      description: serviceDesc,
    };
    const updated = [newService, ...venueServices];
    setVenueServices(updated);
    localStorage.setItem(getServicesStorageKey(), JSON.stringify(updated));
    await syncVenueItemsToSupabase(venueScopeId, 'services', updated, adminProfile?.venueName);
    setServiceName('');
    setServicePrice('');
    setServiceDesc('');
    alert(lang === 'EN' ? 'Special service published successfully!' : 'Service spécial publié avec succès !');
  };

  const handleGalleryUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    compressImage(
      file,
      (compressedUrl) => {
        setGalleryFile(compressedUrl);
      },
      800,
      800
    );
  };

  const handleSaveGalleryPhoto = async (e) => {
    e.preventDefault();
    if (!galleryFile) return;
    const newPhoto = { id: Date.now(), url: galleryFile, caption: galleryCaption || 'VIP Moment' };
    const updated = [newPhoto, ...venueGallery];
    setVenueGallery(updated);
    localStorage.setItem(`camernights_gallery_${venueScopeId}`, JSON.stringify(updated));
    await syncVenueItemsToSupabase(venueScopeId, 'gallery', updated, adminProfile?.venueName);
    setGalleryFile(null);
    setGalleryCaption('');
    alert(
      lang === 'EN'
        ? 'Photo published to homepage and venue page!'
        : "Photo publiée sur la page d'accueil et la page du lieu !"
    );
  };

  const handleDeleteGallery = async (id) => {
    const updated = venueGallery.filter((p) => p.id !== id);
    setVenueGallery(updated);
    localStorage.setItem(`camernights_gallery_${venueScopeId}`, JSON.stringify(updated));
    await syncVenueItemsToSupabase(venueScopeId, 'gallery', updated, adminProfile?.venueName);
  };

  const handleAddStaff = async (e) => {
    e.preventDefault();
    if (!staffName || !staffPhoto) return;
    const newStaff = { id: Date.now(), name: staffName, role: staffRole || 'VIP Host', photo: staffPhoto };
    const updated = [newStaff, ...venueStaff];
    setVenueStaff(updated);
    localStorage.setItem(`camernights_staff_${venueScopeId}`, JSON.stringify(updated));
    await syncVenueItemsToSupabase(venueScopeId, 'staff', updated, adminProfile?.venueName);
    setStaffName('');
    setStaffRole('');
    setStaffPhoto('');
    alert(lang === 'EN' ? 'Staff member added successfully!' : 'Membre du personnel ajouté avec succès !');
  };

  const handleDeleteStaff = async (id) => {
    const updated = venueStaff.filter((s) => s.id !== id);
    setVenueStaff(updated);
    localStorage.setItem(`camernights_staff_${venueScopeId}`, JSON.stringify(updated));
    await syncVenueItemsToSupabase(venueScopeId, 'staff', updated, adminProfile?.venueName);
  };

  const handleAddEvent = async (e) => {
    e.preventDefault();
    if (!eventTitle || !eventDate) return;
    const newEvent = { id: Date.now(), title: eventTitle, date: eventDate, dj: eventDj, price: eventPrice };
    const updated = [newEvent, ...venueEvents];
    setVenueEvents(updated);
    localStorage.setItem(`camernights_events_${venueScopeId}`, JSON.stringify(updated));
    await syncVenueItemsToSupabase(venueScopeId, 'events', updated, adminProfile?.venueName);
    setEventTitle('');
    setEventDate('');
    setEventDj('');
    setEventPrice('');
    alert(
      lang === 'EN'
        ? 'Event added successfully and synced to venue page!'
        : 'Événement ajouté avec succès !'
    );
  };

  const handleDeleteEvent = async (id) => {
    const updated = venueEvents.filter((ev) => ev.id !== id);
    setVenueEvents(updated);
    localStorage.setItem(`camernights_events_${venueScopeId}`, JSON.stringify(updated));
    await syncVenueItemsToSupabase(venueScopeId, 'events', updated, adminProfile?.venueName);
  };

  if (!adminProfile) return null;

  const totalBookingsCount = bookings.length;
  const pendingBookingsCount = bookings.filter((b) => b.status === 'Pending').length;
  const estimatedRevenue = bookings
    .filter((b) => b.status === 'Confirmed' || b.status === 'Approved' || b.status === 'CHECKED IN')
    .reduce((acc, curr) => acc + (parseInt(String(curr.price || '').replace(/[^0-9]/g, '')) || 0), 0);

  const t = {
    EN: {
      back: 'Back',
      title: 'MANAGER OPERATIONS DESK',
      analyticsTab: 'Analytics',
      reservationsTab: 'Reservations',
      menuTab: 'Tables & Menu',
      galleryTab: 'Gallery & Profile',
      staffTab: 'Meet Our Staff',
      eventsTab: 'Events',
      totalReservations: 'TOTAL RESERVATIONS',
      pendingRequests: 'PENDING REQUESTS',
      confirmedRevenue: 'CONFIRMED REVENUE',
      recentBookings: 'RECENT BOOKINGS',
      publishedLive: 'PUBLISHED LIVE',
    },
    FR: {
      back: 'Retour',
      title: 'ESPACE GESTIONNAIRE',
      analyticsTab: 'Analytique',
      reservationsTab: 'Réservations',
      menuTab: 'Tables & Menu',
      galleryTab: 'Galerie & Profil',
      staffTab: 'Notre Équipe',
      eventsTab: 'Événements',
      totalReservations: 'TOTAL RÉSERVATIONS',
      pendingRequests: 'DEMANDES EN ATTENTE',
      confirmedRevenue: 'REVENUS CONFIRMÉS',
      recentBookings: 'RÉSERVATIONS RÉCENTES',
      publishedLive: 'PUBLIÉ EN LIGNE',
    },
  }[lang];

  return (
    <div className="w-full min-h-screen bg-[#111319] text-[#F5F5F7] font-sans pb-24 select-none">
      <header className="sticky top-0 z-40 bg-[#111319]/95 backdrop-blur-md px-5 py-4 border-b border-[#282E3E] flex items-center justify-between shadow-lg">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleBackNavigation}
            className="p-2 bg-[#181B26] border border-[#282E3E] hover:border-[#E5B800] text-[#E5B800] rounded-xl flex items-center gap-1.5 text-xs font-bold transition"
          >
            <ArrowLeft size={16} />
            <span className="hidden sm:inline">{t.back}</span>
          </button>
          <div className="w-7 h-7 rounded-full bg-[#E5B800] overflow-hidden flex items-center justify-center text-[#111319] font-black">
            <Building size={16} />
          </div>
          <div>
            <h1 className="text-sm font-serif font-black tracking-widest text-[#E5B800]">{adminProfile.venueName}</h1>
            <p className="text-[9px] tracking-widest text-[#828B9E] uppercase font-bold">
              {adminProfile.venueCity || adminProfile.city} CENTRE
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="p-2 bg-[#181B26] border border-[#282E3E] text-rose-400 rounded-xl hover:bg-rose-500/10 transition"
        >
          <LogOut size={16} />
        </button>
      </header>

      <main className="max-w-4xl mx-auto px-4 pt-6 space-y-6">
        <div className="bg-[#181B26] border-2 border-[#E5B800]/50 rounded-2xl p-4 flex items-center justify-between shadow-xl">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-[#E5B800] text-[#12141C] rounded-xl flex items-center justify-center font-bold">
              <Shield size={20} />
            </div>
            <div>
              <p className="text-[10px] text-[#E5B800] font-bold">Annual Subscription Active (10 Months Remaining)</p>
              <p className="text-xs font-serif font-black text-white">{adminProfile.venueName} VIP Partner</p>
            </div>
          </div>
          <span className="bg-[#E5B800] text-[#12141C] text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-wider">
            Verified
          </span>
        </div>

        <div className="bg-[#181B26] p-1.5 rounded-2xl border border-[#282E3E] grid grid-cols-6 gap-1 text-center font-black">
          <button
            type="button"
            onClick={() => setActiveTab('dashboard')}
            className={`py-2.5 rounded-xl text-[10px] transition ${
              activeTab === 'dashboard' ? 'bg-[#E5B800] text-[#111319]' : 'text-[#828B9E]'
            }`}
          >
            {t.analyticsTab}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('bookings')}
            className={`py-2.5 rounded-xl text-[10px] transition ${
              activeTab === 'bookings' ? 'bg-[#E5B800] text-[#111319]' : 'text-[#828B9E]'
            }`}
          >
            {t.reservationsTab}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('menu')}
            className={`py-2.5 rounded-xl text-[10px] transition ${
              activeTab === 'menu' ? 'bg-[#E5B800] text-[#111319]' : 'text-[#828B9E]'
            }`}
          >
            {t.menuTab}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('gallery')}
            className={`py-2.5 rounded-xl text-[10px] transition ${
              activeTab === 'gallery' ? 'bg-[#E5B800] text-[#111319]' : 'text-[#828B9E]'
            }`}
          >
            {t.galleryTab}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('staff')}
            className={`py-2.5 rounded-xl text-[10px] transition ${
              activeTab === 'staff' ? 'bg-[#E5B800] text-[#111319]' : 'text-[#828B9E]'
            }`}
          >
            {t.staffTab}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('events')}
            className={`py-2.5 rounded-xl text-[10px] transition ${
              activeTab === 'events' ? 'bg-[#E5B800] text-[#111319]' : 'text-[#828B9E]'
            }`}
          >
            {t.eventsTab}
          </button>
        </div>

        {activeTab === 'dashboard' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-[#181B26] border border-[#282E3E] rounded-2xl p-5 space-y-2 shadow-xl">
                <div className="flex justify-between items-start">
                  <span className="text-[10px] font-black text-[#828B9E] uppercase">{t.totalReservations}</span>
                  <Calendar size={16} className="text-[#E5B800]" />
                </div>
                <p className="text-3xl font-serif font-black text-white">{totalBookingsCount}</p>
                <span className="text-[10px] text-emerald-400 font-bold block">Live reservation feed</span>
              </div>

              <div className="bg-[#181B26] border border-[#282E3E] rounded-2xl p-5 space-y-2 shadow-xl">
                <div className="flex justify-between items-start">
                  <span className="text-[10px] font-black text-[#828B9E] uppercase">{t.pendingRequests}</span>
                  <Bell size={16} className="text-amber-400" />
                </div>
                <p className="text-3xl font-serif font-black text-amber-400">{pendingBookingsCount}</p>
                <span className="text-[10px] text-[#828B9E] block">Requires manager action</span>
              </div>

              <div className="bg-[#181B26] border border-[#282E3E] rounded-2xl p-5 space-y-2 shadow-xl">
                <div className="flex justify-between items-start">
                  <span className="text-[10px] font-black text-[#828B9E] uppercase">{t.confirmedRevenue}</span>
                  <DollarSign size={16} className="text-emerald-400" />
                </div>
                <p className="text-2xl font-serif font-black text-emerald-400">
                  {estimatedRevenue.toLocaleString()} XAF
                </p>
                <span className="text-[10px] text-[#828B9E] block">From confirmed bookings</span>
              </div>
            </div>

            <div className="bg-[#181B26] border border-[#E5B800]/30 rounded-3xl p-6 space-y-4 shadow-xl">
              <h3 className="text-xs font-serif font-black text-[#E5B800] uppercase tracking-wider flex items-center gap-2">
                <QrCode size={16} /> DOOR SECURITY & VIP PASS VERIFIER
              </h3>
              <form onSubmit={handleVerifyPass} className="flex gap-3">
                <input
                  type="text"
                  placeholder="Enter Booking ID / Pass Code (e.g. RES-9981)"
                  value={scanCodeInput}
                  onChange={(e) => setScanCodeInput(e.target.value)}
                  className="flex-1 bg-[#111319] border border-[#282E3E] rounded-xl p-3 text-xs text-white focus:outline-none focus:border-[#E5B800]"
                />
                <button
                  type="submit"
                  className="px-5 py-3 bg-[#E5B800] text-[#111319] font-black text-xs rounded-xl uppercase tracking-wider hover:bg-[#d4a800] transition"
                >
                  Verify Pass
                </button>
              </form>
              {scanResult && (
                <div
                  className={`p-3 rounded-2xl text-xs font-bold ${
                    scanResult.success
                      ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400'
                      : 'bg-rose-500/10 border border-rose-500/30 text-rose-400'
                  }`}
                >
                  {scanResult.message}
                </div>
              )}
            </div>

            <div className="bg-[#181B26] border border-[#282E3E] rounded-3xl p-6 space-y-4 shadow-xl">
              <div className="flex justify-between items-center">
                <h3 className="text-xs font-serif font-black text-[#E5B800] uppercase tracking-wider flex items-center gap-2">
                  <MapPin size={16} /> INTERACTIVE VIP FLOOR PLAN MAP
                </h3>
                <span className="text-[10px] text-[#828B9E]">Tap table to toggle status</span>
              </div>
              {floorTables.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {floorTables.map((tbl) => (
                    <div
                      key={tbl.id}
                      onClick={() => toggleTableStatus(tbl.id)}
                      className={`p-4 rounded-2xl border cursor-pointer transition ${
                        tbl.status === 'Available'
                          ? 'bg-emerald-500/10 border-emerald-500/30 hover:border-emerald-500'
                          : 'bg-rose-500/10 border-rose-500/30 hover:border-rose-500'
                      }`}
                    >
                      <div className="flex justify-between items-center mb-1">
                        <span className="text-xs font-bold text-white uppercase">{tbl.name}</span>
                        <span
                          className={`text-[9px] font-black px-2 py-0.5 rounded-full uppercase ${
                            tbl.status === 'Available'
                              ? 'bg-emerald-500/20 text-emerald-400'
                              : 'bg-rose-500/20 text-rose-400'
                          }`}
                        >
                          {tbl.status}
                        </span>
                      </div>
                      <p className="text-[10px] text-[#828B9E]">
                        {tbl.capacity} • Min: <span className="text-[#E5B800] font-bold">{tbl.minSpend}</span>
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#828B9E] py-4 text-center">No floor tables configured for this venue yet.</p>
              )}
            </div>

            <div className="bg-[#181B26] border border-[#282E3E] rounded-3xl p-6 space-y-4 shadow-xl">
              <h3 className="text-xs font-serif font-black text-[#E5B800] uppercase tracking-wider">
                {t.recentBookings}
              </h3>
              {bookings.length > 0 ? (
                <div className="space-y-3">
                  {bookings.slice(0, 3).map((b) => (
                    <div
                      key={b.id}
                      className="bg-[#111319] border border-[#282E3E] rounded-2xl p-4 flex items-center justify-between"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black text-white">
                            {b.id} - {b.tableType}
                          </span>
                          <span
                            className={`text-[9px] font-black px-2 py-0.5 rounded-full uppercase ${
                              b.status === 'Confirmed' || b.status === 'Approved'
                                ? 'bg-emerald-500/20 text-emerald-400'
                                : b.status === 'CHECKED IN'
                                ? 'bg-purple-500/20 text-purple-400'
                                : 'bg-amber-500/20 text-amber-400'
                            }`}
                          >
                            {b.status}
                          </span>
                        </div>
                        <p className="text-[10px] text-[#828B9E] mt-1">
                          {b.date} at {b.time} • {b.guests} • {b.price} {b.userName ? `• Guest: ${b.userName}` : ''}
                        </p>
                        {b.passCode && (
                          <p className="text-[10px] font-mono text-[#E5B800] mt-1 break-all">{b.passCode}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#828B9E] py-4 text-center">No bookings yet for this venue.</p>
              )}
            </div>
          </div>
        )}

        {activeTab === 'bookings' && (
          <div className="bg-[#181B26] border border-[#282E3E] rounded-3xl p-6 space-y-4 shadow-xl">
            <h3 className="text-xs font-serif font-black text-[#E5B800] uppercase tracking-wider">
              ALL RESERVATION REQUESTS ({bookings.length})
            </h3>
            {bookings.length > 0 ? (
              <div className="space-y-3">
                {bookings.map((b) => (
                  <div key={b.id} className="bg-[#111319] border border-[#282E3E] rounded-2xl p-4 space-y-3">
                    <div className="flex justify-between items-center">
                      <div>
                        <span className="text-[10px] font-mono text-[#828B9E]">
                          {b.id} {b.userName ? `• ${b.userName}` : ''}
                        </span>
                        <h4 className="text-sm font-bold text-white font-serif">{b.tableType}</h4>
                        {b.passCode && (
                          <p className="text-[10px] font-mono text-[#E5B800] mt-0.5 break-all">{b.passCode}</p>
                        )}
                      </div>
                      <span
                        className={`text-[10px] font-black px-3 py-1 rounded-full uppercase ${
                          b.status === 'Confirmed' || b.status === 'Approved'
                            ? 'bg-emerald-500/20 text-emerald-400'
                            : b.status === 'CHECKED IN'
                            ? 'bg-purple-500/20 text-purple-400'
                            : 'bg-amber-500/20 text-amber-400'
                        }`}
                      >
                        {b.status}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-[10px] text-[#828B9E] border-t border-b border-[#282E3E] py-2">
                      <div>
                        Date: <span className="text-white font-bold">{b.date} {b.time}</span>
                      </div>
                      <div>
                        Guests: <span className="text-white font-bold">{b.guests}</span>
                      </div>
                      <div>
                        Min Spend: <span className="text-[#E5B800] font-bold">{b.price}</span>
                      </div>
                    </div>
                    <div className="flex gap-2 justify-end">
                      <button
                        type="button"
                        onClick={() => handleUpdateBookingStatus(b.id, 'Confirmed')}
                        className="bg-emerald-500/20 text-emerald-400 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1"
                      >
                        <CheckCircle2 size={14} /> Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => handleUpdateBookingStatus(b.id, 'CHECKED IN')}
                        className="bg-purple-500/20 text-purple-400 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1"
                      >
                        <QrCode size={14} /> Check In
                      </button>
                      <button
                        type="button"
                        onClick={() => handleUpdateBookingStatus(b.id, 'Cancelled')}
                        className="bg-rose-500/20 text-rose-400 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1"
                      >
                        <XCircle size={14} /> Cancel
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#828B9E] py-8 text-center">No reservation requests yet.</p>
            )}
          </div>
        )}

        {activeTab === 'menu' && (
          <div className="space-y-6">
            <div className="bg-[#181B26] border border-[#282E3E] rounded-3xl p-6 space-y-4 shadow-xl">
              <h3 className="text-xs font-serif font-black text-[#E5B800] uppercase tracking-wider flex items-center gap-2">
                <Table2 size={14} /> VVIP TABLES & BOOTHS ({venueTables.length})
              </h3>
              <form onSubmit={handleAddTable} className="space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] uppercase font-bold text-[#828B9E] block mb-1">Table Name</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Royal VVIP Booth"
                      value={tableName}
                      onChange={(e) => setTableName(e.target.value)}
                      className="w-full bg-[#12141C] border border-[#282E3E] rounded-xl p-3 text-white focus:outline-none focus:border-[#E5B800]"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] uppercase font-bold text-[#828B9E] block mb-1">Minimum Spend</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. 75,000 XAF"
                      value={tablePrice}
                      onChange={(e) => setTablePrice(e.target.value)}
                      className="w-full bg-[#12141C] border border-[#282E3E] rounded-xl p-3 text-white focus:outline-none focus:border-[#E5B800]"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] uppercase font-bold text-[#828B9E] block mb-1">Capacity</label>
                    <select
                      value={tableCapacity}
                      onChange={(e) => setTableCapacity(e.target.value)}
                      className="w-full bg-[#12141C] border border-[#282E3E] rounded-xl p-3 text-white focus:outline-none focus:border-[#E5B800]"
                    >
                      <option value="2-4 Guests">2-4 Guests</option>
                      <option value="4-6 Guests">4-6 Guests</option>
                      <option value="8-10 Guests">8-10 Guests</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] uppercase font-bold text-[#828B9E] block mb-1">Description</label>
                    <input
                      type="text"
                      placeholder="e.g. Private elevated booth near DJ"
                      value={tableDesc}
                      onChange={(e) => setTableDesc(e.target.value)}
                      className="w-full bg-[#12141C] border border-[#282E3E] rounded-xl p-3 text-white focus:outline-none focus:border-[#E5B800]"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full bg-[#E5B800] text-[#111319] font-black text-xs py-3 rounded-xl uppercase tracking-wider shadow-lg hover:bg-[#d4a800] transition"
                >
                  Add Table
                </button>
              </form>

              {venueTables.length > 0 ? (
                <div className="space-y-2 pt-2">
                  {venueTables.map((tbl) => (
                    <div
                      key={tbl.id}
                      className="bg-[#12141C] border border-[#282E3E] rounded-2xl p-3.5 flex items-center justify-between"
                    >
                      <div>
                        <h4 className="text-xs font-bold text-white">{tbl.name}</h4>
                        <p className="text-[10px] text-[#828B9E]">
                          {tbl.capacity} • {tbl.desc}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-black text-[#E5B800]">{tbl.price}</span>
                        <button
                          type="button"
                          onClick={() => handleDeleteTable(tbl.id)}
                          className="p-1.5 bg-rose-500/20 text-rose-400 rounded-lg"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#828B9E] text-center py-3">No tables added yet for this venue.</p>
              )}
            </div>

            <div className="bg-[#181B26] border border-[#282E3E] rounded-3xl p-6 space-y-4 shadow-xl">
              <h3 className="text-xs font-serif font-black text-[#E5B800] uppercase tracking-wider flex items-center gap-2">
                <Sparkles size={14} /> PUBLISH NEW BOTTLE
              </h3>
              <form onSubmit={handleAddDrink} className="space-y-3 text-xs">
                <div>
                  <label className="text-[10px] uppercase font-bold text-[#828B9E] block mb-1">Drink Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. MOET & CHANDON ICE"
                    value={drinkName}
                    onChange={(e) => setDrinkName(e.target.value)}
                    className="w-full bg-[#12141C] border border-[#282E3E] rounded-xl p-3 text-white focus:outline-none focus:border-[#E5B800]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] uppercase font-bold text-[#828B9E] block mb-1">Category</label>
                    <select
                      value={drinkCategory}
                      onChange={(e) => setDrinkCategory(e.target.value)}
                      className="w-full bg-[#12141C] border border-[#282E3E] rounded-xl p-3 text-white focus:outline-none focus:border-[#E5B800]"
                    >
                      <option value="SPIRITS">Spirits & Vodka</option>
                      <option value="CHAMPAGNE">Champagne</option>
                      <option value="WINE">Wine</option>
                      <option value="BEER">Beer</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] uppercase font-bold text-[#828B9E] block mb-1">Price</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. 75,000 XAF"
                      value={drinkPrice}
                      onChange={(e) => setDrinkPrice(e.target.value)}
                      className="w-full bg-[#12141C] border border-[#282E3E] rounded-xl p-3 text-white focus:outline-none focus:border-[#E5B800]"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-[10px] uppercase font-bold text-[#828B9E] block mb-1">
                    Bottle Photo (Optional)
                  </label>
                  <label className="w-full bg-[#12141C] border border-[#282E3E] hover:border-[#E5B800] rounded-xl p-3 cursor-pointer flex items-center justify-center gap-2 text-[#E5B800] transition">
                    <ImageIcon size={16} />
                    <span className="text-xs font-bold text-white">
                      {drinkImage ? 'Photo Selected ✓' : 'Choose Image'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files[0];
                        if (file) {
                          compressImage(file, (compressedUrl) => setDrinkImage(compressedUrl), 300, 300);
                        }
                      }}
                    />
                  </label>
                </div>
                <button
                  type="submit"
                  className="w-full bg-[#E5B800] text-[#111319] font-black text-xs py-3.5 rounded-xl uppercase tracking-wider shadow-lg hover:bg-[#d4a800] transition"
                >
                  Add Drink
                </button>
              </form>
            </div>

            <div className="bg-[#181B26] border border-[#282E3E] rounded-3xl p-6 space-y-4 shadow-xl">
              <h3 className="text-xs font-serif font-black text-[#E5B800] uppercase tracking-wider">
                {t.publishedLive} ({venueDrinks.length})
              </h3>
              {venueDrinks.length > 0 ? (
                <div className="space-y-3">
                  {venueDrinks.map((d) => (
                    <div
                      key={d.id}
                      className="bg-[#12141C] border border-[#282E3E] rounded-2xl p-3.5 flex items-center justify-between"
                    >
                      <div className="flex items-center gap-3">
                        {d.image ? (
                          <div className="w-10 h-10 rounded-xl overflow-hidden">
                            <img src={d.image} alt="" className="w-full h-full object-cover" />
                          </div>
                        ) : (
                          <div className="w-10 h-10 rounded-xl bg-[#181B26] flex items-center justify-center text-[#E5B800]">
                            🍾
                          </div>
                        )}
                        <div>
                          <h4 className="text-xs font-bold text-white">{d.name}</h4>
                          <p className="text-[10px] text-[#828B9E] uppercase">{d.category}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-black text-[#E5B800]">{d.price}</span>
                        <button
                          type="button"
                          onClick={() => handleDeleteDrink(d.id)}
                          className="p-1.5 bg-rose-500/20 text-rose-400 rounded-lg"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#828B9E] text-center py-4">No drinks published for this venue yet.</p>
              )}
            </div>
          </div>
        )}

        {activeTab === 'gallery' && (
          <div className="space-y-6">
            <div className="bg-[#181B26] border border-[#E5B800]/40 rounded-3xl p-6 space-y-4 shadow-xl">
              <h3 className="text-xs font-serif font-black text-[#E5B800] uppercase tracking-wider flex items-center gap-2">
                <ImageIcon size={14} /> UPDATE CLUB PROFILE PICTURE (HOMEPAGE SYNC)
              </h3>
              <form onSubmit={handleUpdateClubImage} className="space-y-3 text-xs">
                <div className="flex items-center gap-4">
                  {clubProfileImage && (
                    <img
                      src={clubProfileImage}
                      alt="Club Profile"
                      className="w-16 h-16 rounded-2xl object-cover border border-[#E5B800]"
                    />
                  )}
                  <label className="flex-1 bg-[#12141C] border border-[#282E3E] hover:border-[#E5B800] rounded-xl p-3.5 cursor-pointer flex items-center justify-center gap-2 text-[#E5B800] transition">
                    <Upload size={16} />
                    <span className="font-bold text-white">
                      {clubProfileImage ? 'Change Image' : 'Upload Profile Picture'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files[0];
                        if (file) {
                          compressImage(file, (compressedUrl) => setClubProfileImage(compressedUrl), 600, 600);
                        }
                      }}
                    />
                  </label>
                </div>
                <button
                  type="submit"
                  className="w-full bg-[#E5B800] text-[#111319] font-black text-xs py-3 rounded-xl uppercase tracking-wider shadow-lg hover:bg-[#d4a800] transition"
                >
                  Sync Profile Picture to Homepage Card
                </button>
              </form>
            </div>

            <div className="bg-[#181B26] border border-[#282E3E] rounded-3xl p-6 space-y-4 shadow-xl">
              <h3 className="text-xs font-serif font-black text-[#E5B800] uppercase tracking-wider flex items-center gap-2">
                <ImageIcon size={14} /> UPLOAD CLUB GALLERY PHOTOS FROM PHONE
              </h3>
              <form onSubmit={handleSaveGalleryPhoto} className="space-y-3 text-xs">
                <label className="w-full bg-[#12141C] border border-[#282E3E] hover:border-[#E5B800] rounded-xl p-4 cursor-pointer flex items-center justify-center gap-2 text-[#E5B800] transition">
                  <Upload size={18} />
                  <span className="font-bold text-white">
                    {galleryFile ? 'Photo Selected ✓' : 'Upload Photo'}
                  </span>
                  <input type="file" accept="image/*" className="hidden" onChange={handleGalleryUpload} />
                </label>
                <input
                  type="text"
                  placeholder="Caption (e.g. VIP Saturday Night)"
                  value={galleryCaption}
                  onChange={(e) => setGalleryCaption(e.target.value)}
                  className="w-full bg-[#12141C] border border-[#282E3E] rounded-xl p-3 text-white focus:outline-none focus:border-[#E5B800]"
                />
                <button
                  type="submit"
                  className="w-full bg-[#E5B800] text-[#111319] font-black text-xs py-3.5 rounded-xl uppercase tracking-wider shadow-lg hover:bg-[#d4a800] transition"
                >
                  Publish Photo
                </button>
              </form>
            </div>

            <div className="bg-[#181B26] border border-[#282E3E] rounded-3xl p-6 space-y-4 shadow-xl">
              <h3 className="text-xs font-serif font-black text-[#E5B800] uppercase tracking-wider">
                GALLERY FEED ({venueGallery.length})
              </h3>
              {venueGallery.length > 0 ? (
                <div className="grid grid-cols-2 gap-3">
                  {venueGallery.map((p) => (
                    <div
                      key={p.id}
                      className="bg-[#12141C] border border-[#282E3E] rounded-2xl overflow-hidden relative group"
                    >
                      <img src={p.url} alt="" className="w-full h-32 object-cover" />
                      <p className="text-[10px] p-2 text-white truncate font-bold">{p.caption}</p>
                      <button
                        type="button"
                        onClick={() => handleDeleteGallery(p.id)}
                        className="absolute top-2 right-2 p-1.5 bg-rose-500 text-white rounded-lg shadow-lg"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#828B9E] text-center py-4">No gallery photos uploaded for this venue yet.</p>
              )}
            </div>
          </div>
        )}

        {activeTab === 'staff' && (
          <div className="space-y-6">
            <div className="bg-[#181B26] border border-[#282E3E] rounded-3xl p-6 space-y-4 shadow-xl">
              <h3 className="text-xs font-serif font-black text-[#E5B800] uppercase tracking-wider flex items-center gap-2">
                <Users size={14} /> ADD STAFF MEMBER (MEET OUR STAFF)
              </h3>
              <form onSubmit={handleAddStaff} className="space-y-3 text-xs">
                <div>
                  <label className="text-[10px] uppercase font-bold text-[#828B9E] block mb-1">Staff Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Brenda Nchinda"
                    value={staffName}
                    onChange={(e) => setStaffName(e.target.value)}
                    className="w-full bg-[#12141C] border border-[#282E3E] rounded-xl p-3 text-white focus:outline-none focus:border-[#E5B800]"
                  />
                </div>
                <div>
                  <label className="text-[10px] uppercase font-bold text-[#828B9E] block mb-1">Role</label>
                  <input
                    type="text"
                    placeholder="e.g. VIP Hostess / Manager"
                    value={staffRole}
                    onChange={(e) => setStaffRole(e.target.value)}
                    className="w-full bg-[#12141C] border border-[#282E3E] rounded-xl p-3 text-white focus:outline-none focus:border-[#E5B800]"
                  />
                </div>
                <div>
                  <label className="text-[10px] uppercase font-bold text-[#828B9E] block mb-1">Staff Photo</label>
                  <label className="w-full bg-[#12141C] border border-[#282E3E] hover:border-[#E5B800] rounded-xl p-3 cursor-pointer flex items-center justify-center gap-2 text-[#E5B800] transition">
                    <ImageIcon size={16} />
                    <span className="text-xs font-bold text-white">
                      {staffPhoto ? 'Photo Selected ✓' : 'Choose Photo'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files[0];
                        if (file) {
                          compressImage(file, (compressedUrl) => setStaffPhoto(compressedUrl), 300, 300);
                        }
                      }}
                    />
                  </label>
                </div>
                <button
                  type="submit"
                  className="w-full bg-[#E5B800] text-[#111319] font-black text-xs py-3.5 rounded-xl uppercase tracking-wider shadow-lg hover:bg-[#d4a800] transition"
                >
                  Add Staff
                </button>
              </form>
            </div>

            <div className="bg-[#181B26] border border-[#282E3E] rounded-3xl p-6 space-y-4 shadow-xl">
              <h3 className="text-xs font-serif font-black text-[#E5B800] uppercase tracking-wider">
                TEAM LIST ({venueStaff.length})
              </h3>
              {venueStaff.length > 0 ? (
                <div className="space-y-3">
                  {venueStaff.map((s) => (
                    <div
                      key={s.id}
                      className="bg-[#12141C] border border-[#282E3E] rounded-2xl p-3 flex items-center justify-between"
                    >
                      <div className="flex items-center gap-3">
                        <img src={s.photo} alt="" className="w-12 h-12 rounded-xl object-cover" />
                        <div>
                          <h4 className="text-xs font-bold text-white">{s.name}</h4>
                          <p className="text-[10px] text-[#E5B800] font-bold">{s.role}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteStaff(s.id)}
                        className="p-2 bg-rose-500/20 text-rose-400 rounded-lg"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#828B9E] text-center py-4">No staff members added for this venue yet.</p>
              )}
            </div>
          </div>
        )}

        {activeTab === 'events' && (
          <div className="space-y-6">
            <div className="bg-[#181B26] border border-[#282E3E] rounded-3xl p-6 space-y-4 shadow-xl">
              <h3 className="text-xs font-serif font-black text-[#E5B800] uppercase tracking-wider flex items-center gap-2">
                <Radio size={14} /> PUBLISH &quot;TONIGHT&apos;S VIBE&quot; EVENT / DJ LINEUP
              </h3>
              <form onSubmit={handleAddEvent} className="space-y-3 text-xs">
                <div>
                  <label className="text-[10px] uppercase font-bold text-[#828B9E] block mb-1">Event Title</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Friday Night Fever"
                    value={eventTitle}
                    onChange={(e) => setEventTitle(e.target.value)}
                    className="w-full bg-[#12141C] border border-[#282E3E] rounded-xl p-3 text-white focus:outline-none focus:border-[#E5B800]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] uppercase font-bold text-[#828B9E] block mb-1">Date</label>
                    <input
                      type="date"
                      required
                      value={eventDate}
                      onChange={(e) => setEventDate(e.target.value)}
                      className="w-full bg-[#12141C] border border-[#282E3E] rounded-xl p-3 text-white focus:outline-none focus:border-[#E5B800]"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] uppercase font-bold text-[#828B9E] block mb-1">
                      Ticket / Entry Fee
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 5,000 XAF"
                      value={eventPrice}
                      onChange={(e) => setEventPrice(e.target.value)}
                      className="w-full bg-[#12141C] border border-[#282E3E] rounded-xl p-3 text-white focus:outline-none focus:border-[#E5B800]"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-[10px] uppercase font-bold text-[#828B9E] block mb-1">
                    DJ / Artist Lineup
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. DJ Maphorisa"
                    value={eventDj}
                    onChange={(e) => setEventDj(e.target.value)}
                    className="w-full bg-[#12141C] border border-[#282E3E] rounded-xl p-3 text-white focus:outline-none focus:border-[#E5B800]"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full bg-[#E5B800] text-[#111319] font-black text-xs py-3.5 rounded-xl uppercase tracking-wider shadow-lg hover:bg-[#d4a800] transition"
                >
                  Publish Event
                </button>
              </form>
            </div>

            <div className="bg-[#181B26] border border-[#282E3E] rounded-3xl p-6 space-y-4 shadow-xl">
              <h3 className="text-xs font-serif font-black text-[#E5B800] uppercase tracking-wider">
                UPCOMING EVENTS FEED ({venueEvents.length})
              </h3>
              {venueEvents.length > 0 ? (
                <div className="space-y-3">
                  {venueEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="bg-[#12141C] border border-[#282E3E] rounded-2xl p-4 flex items-center justify-between"
                    >
                      <div>
                        <h4 className="text-xs font-bold text-white">{ev.title}</h4>
                        <p className="text-[10px] text-[#828B9E] mt-0.5">
                          📅 {ev.date} {ev.dj ? `• 🎤 ${ev.dj}` : ''}
                        </p>
                        {ev.price && <span className="text-[10px] text-[#E5B800] font-bold">{ev.price}</span>}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteEvent(ev.id)}
                        className="p-2 bg-rose-500/20 text-rose-400 rounded-lg"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#828B9E] text-center py-4">No events published for this venue yet.</p>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}