function doPost(e) {
  try {
    const props = PropertiesService.getScriptProperties();
    const body = JSON.parse(e.postData.contents);
    if (!props.getProperty('PROXY_SECRET') || body.secret !== props.getProperty('PROXY_SECRET')) throw new Error('Senha do proxy inválida');
    const auth = api('/auth', null, { clientId: props.getProperty('PLUGGY_CLIENT_ID'), clientSecret: props.getProperty('PLUGGY_CLIENT_SECRET') });
    const accounts = api('/accounts?itemId=' + encodeURIComponent(body.itemId), auth.apiKey).results;
    const from = new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10);
    const transactions = [];
    accounts.forEach(function (account) {
      let next = '?accountId=' + account.id + '&dateFrom=' + from;
      while (next) {
        const page = api('/v2/transactions' + next, auth.apiKey);
        transactions.push.apply(transactions, page.results);
        next = page.next;
      }
    });
    return reply({ accounts: accounts, transactions: transactions });
  } catch (error) {
    return reply({ error: error.message });
  }
}
function api(path, key, payload) {
  const options = { method: payload ? 'post' : 'get', contentType: 'application/json', headers: key ? { 'X-API-KEY': key } : {} };
  if (payload) options.payload = JSON.stringify(payload);
  return JSON.parse(UrlFetchApp.fetch('https://api.pluggy.ai' + path, options).getContentText());
}
function reply(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
