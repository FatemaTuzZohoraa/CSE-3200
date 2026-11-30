import React, { useRef } from "react";
import { QRCodeSVG } from "qrcode.react";
import { X, Calendar, MapPin, CheckCircle, Printer, Download, Sparkles } from "lucide-react";

const fmt = (iso) =>
  new Date(iso).toLocaleString("en-GB", {
    timeZone: "Asia/Dhaka",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });

/**
 * EventTicketModal
 * Renders an official Digital Entry Pass / E-Ticket with QR code.
 * Students show this at the entrance for instant check-in.
 */
export const EventTicketModal = ({ registration, user, onClose }) => {
  const ticketRef = useRef(null);

  if (!registration) return null;

  const roll = user?.email ? user.email.split("@")[0] : "Student";
  const qrValue = `RUET:EVENT:${registration.event_id}:REG:${registration.id}:${user?.email || ""}`;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/70 backdrop-blur-xs">
      <div className="relative w-full max-w-md bg-[#FAF5EF] border border-amber-300 rounded-3xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header bar */}
        <div className="bg-gradient-to-r from-amber-700 via-orange-700 to-amber-900 text-white p-4 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <span className="p-1.5 bg-white/20 rounded-lg">
              <Sparkles className="w-4 h-4 text-amber-200" />
            </span>
            <div>
              <p className="text-[10px] uppercase font-bold tracking-widest text-amber-200">RUET Club Zone</p>
              <h3 className="font-bold text-sm leading-tight">Digital Event Pass</h3>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-full bg-black/20 hover:bg-black/40 text-white/90 hover:text-white transition-all"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Printable Ticket Body */}
        <div ref={ticketRef} className="p-6 space-y-5 bg-white/80">
          <div className="text-center space-y-1">
            <span className="text-[10px] font-bold text-amber-800 uppercase tracking-wider bg-amber-100/70 px-2.5 py-0.5 rounded-full border border-amber-300">
              {registration.club_name}
            </span>
            <h2 className="text-lg font-bold text-stone-900 font-serif leading-snug pt-1">
              {registration.title}
            </h2>
          </div>

          {/* QR Code Centerpiece */}
          <div className="flex flex-col items-center justify-center p-4 bg-white rounded-2xl border-2 border-dashed border-amber-300/80 shadow-xs">
            <QRCodeSVG
              value={qrValue}
              size={160}
              level="H"
              fgColor="#451a03"
              bgColor="#ffffff"
            />
            <p className="text-[10px] text-stone-400 mt-2 font-mono tracking-wider">
              PASS #{registration.id.toString().padStart(6, "0")}
            </p>
            <span className="text-[11px] font-semibold text-emerald-800 flex items-center gap-1 mt-1">
              <CheckCircle className="w-3.5 h-3.5" />
              {registration.status === "attended" ? "Attendance Recorded" : "Valid Entry Pass"}
            </span>
          </div>

          {/* Attendee Details Card */}
          <div className="grid grid-cols-2 gap-3 p-3.5 bg-amber-50/60 rounded-xl border border-amber-200/80 text-xs">
            <div>
              <p className="text-[10px] text-stone-400 font-semibold uppercase">Attendee</p>
              <p className="font-bold text-stone-800 truncate">{user?.name}</p>
              <p className="text-[11px] text-stone-500 font-mono">Roll: {roll}</p>
            </div>
            <div>
              <p className="text-[10px] text-stone-400 font-semibold uppercase">Status</p>
              <span className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold capitalize mt-0.5 ${
                registration.status === "attended"
                  ? "bg-emerald-100 text-emerald-900 border border-emerald-300"
                  : "bg-amber-100 text-amber-900 border border-amber-300"
              }`}>
                {registration.status}
              </span>
            </div>
            <div className="col-span-2 pt-2 border-t border-amber-200/60 space-y-1 text-stone-600">
              <p className="flex items-center gap-1.5 text-[11px]">
                <Calendar className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                <span>{fmt(registration.start_at)}</span>
              </p>
              <p className="flex items-center gap-1.5 text-[11px]">
                <MapPin className="w-3.5 h-3.5 text-orange-700 shrink-0" />
                <span className="truncate">{registration.venue}</span>
              </p>
            </div>
          </div>
        </div>

        {/* Footer actions */}
        <div className="p-4 bg-amber-100/50 border-t border-amber-200/80 flex items-center justify-between gap-3">
          <p className="text-[10px] text-stone-500">
            Show this QR code at the registration desk for check-in.
          </p>
          <button
            onClick={handlePrint}
            className="flex items-center gap-1.5 px-4 py-2 bg-stone-900 hover:bg-stone-800 text-white rounded-xl text-xs font-bold transition-all shadow-sm shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Pass</span>
          </button>
        </div>

      </div>
    </div>
  );
};
