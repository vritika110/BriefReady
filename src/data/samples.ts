import type { SampleRequest } from '../types/brief.ts';

export const SAMPLE_REQUESTS: SampleRequest[] = [
  {
    id: 'classic-vague',
    label: 'Classic Vague Website',
    channel: 'WhatsApp DM',
    domain: 'website',
    text: 'Hi! Build a modern website quickly for our business — keep it simple and user-friendly.',
  },
  {
    id: 'bakery-partial',
    label: 'Local Bakery (Partial Details)',
    channel: 'Email',
    domain: 'website',
    text: 'Hey team, we need a clean, mobile-friendly website for our bakery by 15 January 2027. Must have 4 pages: Home, Menu, About, and Contact with an inquiry form. We will provide the logo and food photos, and our budget is around ₹25,000. Maybe add online payments later if possible. Make it look premium and SEO-friendly!',
  },
  {
    id: 'booking-app',
    label: 'Tutor Booking App',
    channel: 'WhatsApp',
    domain: 'webapp',
    text: 'Can you build a simple web app ASAP where students can find tutors, book a slot, and get reminders? We need login, admin panel, and analytics. Keep it scalable and affordable — similar to Calendly with some AI-powered recommendations. We will figure out the branding later.',
  },
  {
    id: 'fitness-redesign',
    label: 'Fitness Brand Redesign',
    channel: 'Slack / Chat',
    domain: 'design',
    text: 'Looking for a fresh, eye-catching redesign of our fitness landing page and onboarding screens in Figma. Needs to feel modern and intuitive for Gen-Z users. Our marketing lead will share final copy next week. Target handoff is 28 December 2026. Please include a few screens and everything needed for dev handoff.',
  },
];
