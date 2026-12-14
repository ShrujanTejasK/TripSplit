# TripSplit

[Open TripSplit on Vercel](https://tripsplit-one-rho.vercel.app)

Split group expenses, claim receipt items, track repayments, and settle through UPI.

The Vercel frontend forwards room requests to the existing TripSplit backend so groups and balances use the same storage. Browser-saved group shortcuts are specific to each domain. To open an existing room on Vercel, use the same personal room path and invite fragment on the Vercel domain.

Edit the HTML, features, or worker API source, then run `node scripts/assemble.mjs` to regenerate the worker. The repository contains application source. Group records and invite keys live in the backend.
