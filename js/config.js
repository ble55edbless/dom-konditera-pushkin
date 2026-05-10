/* =============================================================
   Menu data source configuration
   -------------------------------------------------------------
   - To use Google Sheets:
       1) Set MENU_SOURCE = 'google_sheets'
       2) Paste the published CSV URL into GOOGLE_SHEETS_CSV_URL
   - To use the bundled local CSV (data/menu.csv):
       1) Set MENU_SOURCE = 'local_csv'
============================================================= */
window.PUSHKIN_CONFIG = {
  MENU_SOURCE: 'local_csv', // 'google_sheets' | 'local_csv'

  GOOGLE_SHEETS_CSV_URL:
    'https://docs.google.com/spreadsheets/d/[SHEET_ID]/export?format=csv&gid=0',

  LOCAL_CSV_PATH: 'data/menu.csv',

  CACHE_KEY: 'pushkin_menu_data',
  CACHE_TTL: 30 * 60 * 1000, // 30 minutes
};
