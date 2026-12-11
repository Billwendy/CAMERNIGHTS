'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Phone, ArrowLeft, AlertCircle, MessageCircle } from 'lucide-react';
import Link from 'next/link';
import { supabase } from '@/lib/supabaseClient';
import {
  formatXAFPrice,
  fetchMergedReservations,
} from '@/lib/camernightsSync';

export default function BookingsPage() {
  const [bookings, setBookings] = useState([]);
  const [lang, setLang] = useState('EN');

  const loadUserBookings = useCallback(async () => {
    const updatedLang = localStorage.getItem('camernights_lang');
    if (updatedLang) setLang(updatedLang);

    const rawUser = localStorage.getItem('camernights_user_profile');
    const parsedUser = rawUser ? JSON.parse(rawUser) : null;
    const userEmail =
      parsedUser && parsedUser.isLoggedIn && parsedUser.email
        ? String(parsedUser.email).trim().toLowerCase()
        : '';

    const userScopedBookings = userEmail
      ? JSON.parse(localStorage.getItem(`camernights_user_bookings_${userEmail}`) || '[]')
      : [];
    const adminCacheBookings = JSON.parse(
      localStorage.getItem('camernights_admin_bookings') || '[]'
    );

    const localCandidates = userEmail
      ? [
          ...userScopedBookings,
          ...adminCacheBookings.filter(
            (b) => (b.userEmail || '').trim().toLowerCase() === userEmail
          ),
        ]
      : [...userScopedBookings, ...adminCacheBookings];

    const merged = await fetchMergedReservations(
      localCandidates,
      userEmail ? { userEmail } : {}
    );

    const filtered = userEmail
      ? merged.filter(
          (b) =>
            !b.userEmail ||
            String(b.userEmail).trim().toLowerCase() === userEmail
        )
      : merged;

    setBookings(filtered);
  }, []);

  useEffect(() => {
    loadUserBookings();

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        loadUserBookings();
      }
    };

    window.addEventListener('storage', loadUserBookings);
    window.addEventListener('camernights_booking_updated', loadUserBookings);
    window.addEventListener('camernights_new_booking', loadUserBookings);
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    const channel = supabase
      .channel('reservations-live-feed')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'reservations' },
        () => {
          loadUserBookings();
        }
      )
      .subscribe();

    return () => {
      window.removeEventListener('storage', loadUserBookings);
      window.removeEventListener('camernights_booking_updated', loadUserBookings);
      window.removeEventListener('camernights_new_booking', loadUserBookings);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      supabase.removeChannel(channel);
    };
  }, [loadUserBookings]);

  const t = {
    EN: {
      title: 'MY RESERVATIONS',
      subtitle: 'Live VIP Table Status',
      confirmed: 'CONFIRMED BY CLUB',
      checkedIn: 'CHECKED IN',
      declined: 'DECLINED BY CLUB',
      pending: 'AWAITING APPROVAL',
      contactHost: 'Contact Host',
      receiptBtn: 'WhatsApp Pass Receipt',
      noBookings: 'No Active Bookings',
      noBookingsDesc: 'You haven’t reserved any VIP tables yet.',
      explore: 'Explore Venues',
    },
    FR: {
      title: 'MES RÉSERVATIONS',
      subtitle: 'Statut des Tables VIP en Direct',
      confirmed: 'CONFIRMÉ PAR LE CLUB',
      checkedIn: 'ENREGISTRÉ',
      declined: 'REFUSÉ PAR LE CLUB',
      pending: 'EN ATTENTE D’APPROBATION',
      contactHost: 'Contacter l’Hôte',
      receiptBtn: 'Reçu Pass WhatsApp',
      noBookings: 'Aucune Réservation',
      noBookingsDesc: 'Vous n’avez pas encore réservé de table VIP.',
      explore: 'Explorer les Clubs',
    },
  }[lang];

  const getStatusLabel = (status) => {
    const normalized = String(status || '').toUpperCase();
    if (normalized === 'CONFIRMED' || normalized === 'APPROVED') return t.confirmed;
    if (normalized === 'CHECKED IN') return t.checkedIn;
    if (normalized === 'DECLINED' || normalized === 'CANCELLED') return t.declined;
    return t.pending;
  };

  const getStatusClasses = (status) => {
    const normalized = String(status || '').toUpperCase();
    if (normalized === 'CONFIRMED' || normalized === 'APPROVED') {
      return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30';
    }
    if (normalized === 'CHECKED IN') {
      return 'bg-purple-500/10 text-purple-400 border-purple-500/30';
    }
    if (normalized === 'DECLINED' || normalized === 'CANCELLED') {
      return 'bg-rose-500/10 text-rose-400 border-rose-500/30';
    }
    return 'bg-amber-500/10 text-amber-400 border-amber-500/30';
  };

  const handleShareWhatsAppReceipt = (item) => {
    const formattedSpend = formatXAFPrice(item.price) || item.price || '0 XAF';
    const passRef = item.passCode || item.id;
    const message = encodeURIComponent(
      `🎉 *CAMERNIGHTS VIP ENTRY PASS*\n` +
        `-----------------------------------\n` +
        `📌 *Booking ID:* ${item.id}\n` +
        `🎫 *Pass Code:* ${passRef}\n` +
        `🏢 *Venue:* ${item.venueName} (${item.venueCity})\n` +
        `🛋️ *Table:* ${item.tableType}\n` +
        `👥 *Guests:* ${item.guests}\n` +
        `📅 *Date:* ${item.date}\n` +
        `⏰ *Time:* ${item.time}\n` +
        `💰 *Minimum Spend:* ${formattedSpend}\n` +
        `STATUS: *${getStatusLabel(item.status)}*\n` +
        `-----------------------------------\n` +
        `Show this digital pass to the VIP entrance host.`
    );
    const phone = (item.managerContact || '+237670000001').replace(/[^0-9]/g, '');
    window.open(`https://wa.me/${phone}?text=${message}`, '_blank');
  };

  return (
    <div className="w-full min-h-screen bg-[#0F0F12] text-[#F5F5F7] pb-24 font-sans select-none">
      {/* HEADER BAR */}
      <header className="sticky top-0 z-40 bg-[#0F0F12]/95 px-6 py-4 border-b border-[#1B1B22] flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="p-2 bg-[#1B1B22] border border-[#2C2C35] rounded-xl text-[#D4AF37] hover:scale-105 transition"
          >
            <ArrowLeft size={18} />
          </Link>
          <div>
            <h1 className="text-lg font-serif font-bold text-[#F5F5F7]">{t.title}</h1>
            <p className="text-[10px] text-[#8E8E93] uppercase">{t.subtitle}</p>
          </div>
        </div>
        <div className="w-8" />
      </header>

      {/* RESERVATIONS LIST */}
      <main className="px-5 pt-6 max-w-2xl mx-auto space-y-4">
        {bookings.length > 0 ? (
          bookings.map((item) => {
            const formattedPrice = formatXAFPrice(item.price) || item.price;
            return (
              <div
                key={item.id}
                className="bg-[#1B1B22] border border-[#2C2C35] rounded-2xl p-5 shadow-lg space-y-4"
              >
                <div className="flex items-center justify-between pb-3 border-b border-[#2C2C35]">
                  <span className="text-xs font-mono text-[#8E8E93]">
                    ID: <strong className="text-[#F5F5F7]">{item.id}</strong>
                  </span>
                  <span
                    className={`text-[10px] font-bold px-3 py-1 rounded-full border ${getStatusClasses(
                      item.status
                    )}`}
                  >
                    {getStatusLabel(item.status)}
                  </span>
                </div>

                <div>
                  <h3 className="text-base font-bold text-white">{item.venueName}</h3>
                  <p className="text-xs text-[#8E8E93] mt-0.5">
                    {item.tableType} • {item.date} @ {item.time}
                  </p>
                  {formattedPrice && (
                    <p className="text-xs font-bold text-[#D4AF37] mt-1">{formattedPrice}</p>
                  )}
                  {item.passCode && (
                    <p className="text-[10px] font-mono text-[#D4AF37] mt-1 break-all">
                      Pass: {item.passCode}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                  <a
                    href={`https://wa.me/${(item.managerContact || '').replace(/[^0-9]/g, '')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bg-[#2C2C35] hover:bg-[#383842] transition text-xs font-bold py-2.5 rounded-xl flex items-center justify-center gap-2 text-white"
                  >
                    <Phone size={14} className="text-[#D4AF37]" />
                    <span>{t.contactHost}</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => handleShareWhatsAppReceipt(item)}
                    className="bg-[#25D366]/20 border border-[#25D366]/40 hover:bg-[#25D366]/30 transition text-[#25D366] text-xs font-bold py-2.5 rounded-xl flex items-center justify-center gap-2"
                  >
                    <MessageCircle size={14} />
                    <span>{t.receiptBtn}</span>
                  </button>
                </div>
              </div>
            );
          })
        ) : (
          <div className="text-center py-16 bg-[#1B1B22] border border-[#2C2C35] rounded-2xl p-6">
            <AlertCircle size={32} className="mx-auto text-[#8E8E93] mb-3" />
            <h3 className="font-bold text-sm text-[#F5F5F7]">{t.noBookings}</h3>
            <p className="text-xs text-[#8E8E93] mt-1 mb-4">{t.noBookingsDesc}</p>
            <Link
              href="/"
              className="inline-block bg-[#D4AF37] hover:bg-[#b8972e] transition text-[#0F0F12] font-bold text-xs px-5 py-2.5 rounded-xl uppercase tracking-wider"
            >
              {t.explore}
            </Link>
          </div>
        )}
      </main>
    </div>
  );
}