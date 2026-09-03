// Recorded SERP for the Resend demo run.
//
// Provenance: every url and title below was returned by a live web search on
// 2026-09-03 for the exact query it sits under. Snippets are the meta
// description each page serves, fetched by scripts/fill-snippets.mjs, so a
// reader can open any url and check the line. Nothing here is written by hand.
//
// brandCited and competitorsCited are NOT stored: lib/integrations/nimble.ts
// derives them from these rows with the same code the live path uses, so the
// replay cannot claim a citation the sources do not carry.
//
// Known difference from a live Nimble call, stated because it moves a number.
// Nimble returns a snippet cut around the query; a meta description describes
// the whole page. On a listicle that names ten vendors, the description names
// them too, so the brand scores as cited more readily than it would on a
// query-centred snippet. It is why "email API with the best developer
// experience" counts as cited here: courier.com's own description lists Resend
// among the vendors it compares, which anyone can open and read. The recorded
// run therefore finds one gap out of five, not two.

import type { NimbleSearchResult } from '@/lib/integrations/nimble';

export const RECORDED_SERP: Record<string, NimbleSearchResult[]> = {
  'best transactional email API for developers': [
    {
      url: 'https://www.emailvendorselection.com/best-email-api/',
      title: '11 Best Email API Services for Developers in 2026 (Reviewed)',
      snippet: 'The best email API services are Mailtrap, Brevo, SMTP.com, SMTP2GO, MailerSend, and Mailgun. Read our full review to find out which is best for you.',
    },
    {
      url: 'https://mailtrap.io/blog/best-email-api/',
      title: '6 Best Email API For Developers Compared [2026]',
      snippet: 'I compared 6 best email APIs for developers: Mailtrap, Mailgun, SendGrid, and others, on deliverability, pricing, dev experience, security, and more.',
    },
    {
      url: 'https://mailtrap.io/blog/transactional-email-services/',
      title: '6 Best Transactional Email Services Compared [2026]',
      snippet: 'We tested 6 transactional email services: Mailtrap, SendGrid, Mailgun, and more on deliverability, pricing, dev experience, and AI-readiness. See 2026 results.',
    },
    {
      url: 'https://www.mailgun.com/',
      title: 'Transactional Email API Service For Developers | Mailgun',
      snippet: 'Powerful Transactional Email APIs that enable you to send, receive, and track emails, built with developers in mind. Learn more today!',
    },
    {
      url: 'https://www.emailvendorselection.com/transactional-email-services/',
      title: '12 Best Transactional Email Services in 2026 (Reviewed)',
      snippet: 'Discover the best transactional email services for developers and marketers. We review and compare pros and cons, features, pricing, deliverability, and APIs.',
    },
    {
      url: 'https://www.stackshare.io/transactional-email',
      title: 'What are the best Transactional Email Tools?',
      snippet: '',
    },
  ],

  'send emails from a Next.js app': [
    {
      url: 'https://resend.com/docs/send-with-nextjs',
      title: 'Send emails with Next.js - Resend',
      snippet: 'Learn how to send your first email using Next.js and the Resend Node.js SDK.',
    },
    {
      url: 'https://dev.to/sendlayer/how-to-send-emails-in-nextjs-via-smtp-with-email-api-4480',
      title: 'How to send emails in Next.js via SMTP with email API - DEV Community',
      snippet: 'One of the most common features modern web applications require is email notifications. If you\'re... Tagged with nextjs, javascript, node, webdev.',
    },
    {
      url: 'https://mailtrap.io/blog/nextjs-send-email/',
      title: 'Next.js Send Email: Tutorial with Code Snippets [2026]',
      snippet: 'Learn how to send email in Next.js using frontend and backend methods: EmailJS, Nodemailer, SMTP, and email API. Click here.',
    },
    {
      url: 'https://sendlayer.com/blog/how-to-send-emails-in-next-js-via-smtp-with-nodemailer/',
      title: 'How to Send Emails in Next.js via SMTP with Nodemailer',
      snippet: 'Want to implement email functionality in your Next.js application? Our beginner\'s guide will walk you through the steps on how to send emails in Nextjs.',
    },
    {
      url: 'https://www.sequenzy.com/blog/send-emails-nextjs',
      title: 'How to Send Emails in Next.js (App Router, 2026) | Sequenzy',
      snippet: 'A practical guide to sending transactional and marketing emails from your Next.js app. Covers API routes, server actions, React Email templates, and production patterns with Sequenzy, Resend, and SendGrid.',
    },
    {
      url: 'https://github.com/AliKdhim87/emailjs-nextjs-app',
      title: 'emailjs nextjs app',
      snippet: 'Contribute to AliKdhim87/emailjs-nextjs-app development by creating an account on GitHub.',
    },
  ],

  'Resend vs SendGrid comparison': [
    {
      url: 'https://www.courier.com/integrations/compare/resend-vs-sendgrid',
      title: 'Resend vs SendGrid: Email Provider Comparison (2026)',
      snippet: 'Compare Resend vs SendGrid on pricing, features, reviews, and ease of use to pick the best email provider for your needs.',
    },
    {
      url: 'https://dreamlit.ai/blog/resend-vs-sendgrid-vs-dreamlit',
      title: 'Resend vs SendGrid in 2026: What the Comparisons Leave Out | Dreamlit AI',
      snippet: 'Resend is fast and modern. SendGrid has scale but a dead free tier. Full pricing comparison, feature matrix, and a third approach worth knowing about.',
    },
    {
      url: 'https://www.sequenzy.com/versus/resend-vs-sendgrid',
      title: 'Resend vs SendGrid: Which Is Better in 2026? (Pros & Cons) | Sequenzy',
      snippet: 'Compare Resend and SendGrid for transactional email. Modern DX vs enterprise reliability. Pricing from $15/mo. Find the right email API for your app.',
    },
    {
      url: 'https://nuntly.com/versus/resend-vs-sendgrid',
      title: 'Resend vs SendGrid: Which email API is better in 2026? | Nuntly',
      snippet: 'Resend vs SendGrid in 2026: pricing, free tiers, deliverability, and developer experience compared side by side. See which email API fits your stack.',
    },
    {
      url: 'https://xmit.sh/versus/resend-vs-sendgrid',
      title: 'Resend vs SendGrid: Which Costs Less at Scale? (2026) | Transmit',
      snippet: 'SendGrid killed its free tier. Resend caps at 100/day free. We compare real costs at 10K, 50K, and 100K emails/mo, plus deliverability and DX.',
    },
    {
      url: 'https://forwardemail.net/en/blog/resend-vs-sendgrid-email-service-comparison',
      title: 'Resend vs Sendgrid Comparison (2026)',
      snippet: 'Compare Resend vs Sendgrid email services. In-depth analysis of features, pricing, security, privacy, and storage to find the best email provider for your needs.',
    },
  ],

  'transactional email API with React templates': [
    {
      url: 'https://sendlayer.com/blog/how-to-design-email-templates-in-react-js/',
      title: 'React Email Template: How to Design Email Templates in React.js',
      snippet: 'Want to build professional email templates in your React app? Learn how to create responsive email templates using React.Email and integrate email sending.',
    },
    {
      url: 'https://resend.com/docs/dashboard/emails/email-templates',
      title: 'Using Templates - Resend',
      snippet: 'Learn how to use Templates to send transactional emails.',
    },
    {
      url: 'https://ecosire.com/blog/react-email-templates-guide',
      title: 'React Email Templates 2026: Production Guide (Tailwind, Spam-Tested) | ECOSIRE',
      snippet: 'Ship transactional emails that deliver in 2026: React Email, Tailwind, dark mode, spam-score tested across Gmail, Outlook, Apple Mail. 4 templates inside.',
    },
    {
      url: 'https://adminlte.io/blog/free-email-templates/',
      title: '20 Best Free Email Templates (HTML + React) 2026 - AdminLTE.IO',
      snippet: 'Free HTML and React email templates plus the constraints that make email different: tables, inline CSS, Outlook rendering, dark mode and client testing.',
    },
    {
      url: 'https://www.mailersend.com/integrations/react-email-mailersend',
      title: 'Build and send emails using React and TypeScript',
      snippet: 'Send transactional emails with ease using the React and MailerSend integration. Get high deliverability rates, detailed analytics, and easy API integration.',
    },
    {
      url: 'https://www.sequenzy.com/blog/best-email-tools-with-react-email-support',
      title: '21 Best Email Tools With React Email Support (2026) | Sequenzy',
      snippet: 'Compare email platforms that support React Email for building email templates with JSX components. Build type-safe, responsive emails using React. Covers Sequenzy, Resend, Postmark, SendGrid, and Amazon SES.',
    },
  ],

  'email API with the best developer experience': [
    {
      url: 'https://mailtrap.io/blog/best-email-api/',
      title: '6 Best Email API For Developers Compared [2026]',
      snippet: 'I compared 6 best email APIs for developers: Mailtrap, Mailgun, SendGrid, and others, on deliverability, pricing, dev experience, security, and more.',
    },
    {
      url: 'https://mailtrap.io/blog/best-email-api-for-nodejs-developers/',
      title: '5 Best Email API for Node.js Developers Tested & Compared',
      snippet: 'I compared 5 best email APIs for Node.js developers on SDK quality, framework compatibility, flexibility, email infrastructure, pricing, and more.',
    },
    {
      url: 'https://www.courier.com/blog/best-email-api-providers-for-developers',
      title: 'Best Email API for Developers in 2026: A Technical Comparison',
      snippet: 'Compare SendGrid, Postmark API, Mailgun, Amazon SES, Resend, and Courier for transactional email, multi-channel routing, and developer experience.',
    },
    {
      url: 'https://bentonow.com/posts/best-email-api-for-developers',
      title: 'Best Email API for Developers: Compare Developer-Friendly Email APIs | Bento',
      snippet: 'Find the best email API services for developers. Compare REST APIs, SDKs, webhooks, and developer experience across email service providers.',
    },
    {
      url: 'https://postmarkapp.com/blog/best-email-api',
      title: 'The 6 best email APIs for developers [2026 comparison] | Postmark',
      snippet: 'Do you need a reliable email API to integrate email functionality into your app? Heres a list of the most popular options for developers.',
    },
    {
      url: 'https://www.emailvendorselection.com/best-email-api/',
      title: '11 Best Email API Services for Developers in 2026 (Reviewed)',
      snippet: 'The best email API services are Mailtrap, Brevo, SMTP.com, SMTP2GO, MailerSend, and Mailgun. Read our full review to find out which is best for you.',
    },
  ],
};

export const RECORDED_QUERIES = Object.keys(RECORDED_SERP);

export const SERP_RECORDED_ON = '2026-09-03';
