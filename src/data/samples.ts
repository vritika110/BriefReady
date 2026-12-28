import type { SampleRequest } from '../types/brief.ts';

export const SAMPLE_REQUESTS: SampleRequest[] = [
  {
    id: 'classic-vague',
    label: 'Classic Vague Website',
    channel: 'WhatsApp DM',
    domain: 'website',
    text: 'Hi! Build a modern website quickly for our business — keep it simple and user-friendly.',
    sampleFollowUp:
      'Hi Priya! We need 5 pages: Home, About, Services, Testimonials, and Contact with an inquiry form. Launch by 25 February 2027. Our budget is around ₹40,000 fixed. We will provide the logo, text copy, and photos. Target audience is local small businesses. We like https://linear.app as a style reference. Done when approved by Rohan Mehta with 2 revision rounds. We will handle updates ourselves after handoff.',
  },
  {
    id: 'bakery-partial',
    label: 'Local Bakery (Partial Details)',
    channel: 'Email',
    domain: 'website',
    text: 'Hey team, we need a clean, mobile-friendly website for our bakery by 15 January 2027. Must have 4 pages: Home, Menu, About, and Contact with an inquiry form. We will provide the logo and food photos, and our budget is around ₹25,000. Maybe add online payments later if possible. Make it look premium and SEO-friendly! Contact me at priya@sweetcrumb.in or +91 98765 43210.',
    sampleFollowUp:
      'Thanks! Primary audience is local customers looking to pre-order cakes. Please host it on Vercel, we already have a domain on GoDaddy. Done when the contact form sends emails cleanly and 2 revision rounds are signed off by Priya Sharma. After launch, our team will manage updates internally.',
  },
  {
    id: 'booking-app',
    label: 'Tutor Booking App',
    channel: 'WhatsApp',
    domain: 'webapp',
    text: 'Can you build a simple web app ASAP where students can find tutors, book a slot, and get reminders? We need login, admin panel, and analytics. Keep it scalable and affordable — similar to Calendly with some AI-powered recommendations. We will figure out the branding later.',
    sampleFollowUp:
      'Sure! Target launch is 10 March 2027 with a budget of ₹1,20,000. V1 needs 6 screens: Landing, Tutor Search, Tutor Profile, Booking Calendar, Student Dashboard, and Admin Panel. We will provide brand guidelines and copy by 1 Feb. Use React and Supabase. Done when students can book a slot end-to-end and admin approves it, 2 revision rounds. Primary audience is college students preparing for exams.',
  },
  {
    id: 'fitness-redesign',
    label: 'Fitness Brand Redesign',
    channel: 'Slack / Chat',
    domain: 'design',
    text: 'Looking for a fresh, eye-catching redesign of our fitness landing page and onboarding screens in Figma. Needs to feel modern and intuitive for Gen-Z users. Our marketing lead will share final copy next week. Target handoff is 28 December 2026. Please include a few screens and everything needed for dev handoff.',
    sampleFollowUp:
      'Confirming: 6 screens total in an editable Figma file with dev handoff specs. Budget is $1,200. Reference vibe: https://www.strava.com. Done when final approval is given by Neha Kapoor after 2 revision rounds. We will handle ongoing updates internally.',
  },
];
