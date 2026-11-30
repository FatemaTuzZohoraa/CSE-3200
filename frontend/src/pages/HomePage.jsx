import React from "react";
import { useNavigate } from "react-router-dom";
import { HeroSection } from "../components/HeroSection";
import { ClubDirectory } from "../components/ClubDirectory";
import { EventsSection } from "../components/EventsSection";

export const HomePage = () => {
  const navigate = useNavigate();

  return (
    <>
      <HeroSection />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-12">
        <div id="clubs">
          <ClubDirectory onViewClub={(club) => navigate(`/clubs/${club.id}`)} />
        </div>

        <EventsSection />
      </main>
    </>
  );
};