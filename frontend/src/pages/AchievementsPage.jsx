import React from "react";
import { AchievementShowcase } from "../components/AchievementShowcase";

/**
 * AchievementsPage  ->  route: /achievements
 * Public wall of club achievements, loaded from GET /api/achievements.
 * Club presidents also get an "Add an achievement" form.
 */
export const AchievementsPage = () => (
  <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
    <AchievementShowcase />
  </main>
);
