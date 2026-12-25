import { GeistMono } from 'geist/font/mono';
import { GeistSans } from 'geist/font/sans';

/** Goes on <html>. styles/globals.css builds `font-sans` and `font-mono` on the variables these define. */
export const fontVariables = `${GeistSans.variable} ${GeistMono.variable}`;
