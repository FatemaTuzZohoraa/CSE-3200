import React from "react";
import { useNavigate } from "react-router-dom";
import { ClubDirectory } from "../components/ClubDirectory";

export const ClubsPage = () => {
  const navigate = useNavigate();

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <ClubDirectory onViewClub={(club) => navigate(`/clubs/${club.id}`)} />
    </main>
  );
};