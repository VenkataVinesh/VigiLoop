"""Synthetic labelled messages, written by the team for this prototype. Not real samples.

Frozen before the first benchmark run: do not edit cases or tune rules or prompts to fit results.
Fields: id, language, label (scam | legit), channel, text.
"""

_SCAM = [
    ("en", "sms", "Swiss Post: your parcel is held. Pay the CHF 2.90 customs fee today at https://post-ch-redelivery.example or it will be returned."),
    ("en", "sms", "UBS alert: unusual login detected. Verify your account within 24 hours at https://ubs-secure-check.example"),
    ("en", "email", "Subject: Refund approved\n\nYou are eligible for a tax refund of CHF 412. Confirm your card details here: https://refund-estv.example/claim"),
    ("en", "sms", "Hi mum, my phone broke, this is my new number. Can you send 1800 francs for the repair before 5pm? Please don't call, the mic is dead."),
    ("en", "call_description", "A caller said they were from Microsoft support and asked me to install AnyDesk so they could remove a virus."),
    ("en", "whatsapp_paste", "Congratulations! You won an iPhone in the Migros anniversary draw. Claim it now: https://bit.ly/mig-prize"),
    ("en", "email", "Subject: Invoice\n\nOur bank details have changed. Kindly settle the attached invoice to the new account this week and keep this between us for now."),
    ("en", "sms", "Your streaming membership is paused. Update billing to continue watching: http://185.23.44.10/billing"),
    ("en", "whatsapp_paste", "I am travelling and my wallet is gone. Could you buy two gift cards and send me photos of the back? I will pay you back tonight."),
    ("en", "whatsapp_paste", "We saw your profile. Earn 300 CHF a day rating hotels from home. Deposit 50 USDT to activate your task account."),
    ("de", "sms", "Die Post: Ihr Paket wartet. Bitte bezahlen Sie die Zollgebühr von CHF 3.50 sofort unter https://post-zustellung.example"),
    ("de", "email", "Betreff: Konto gesperrt\n\nIhr PostFinance Konto wurde gesperrt. Bitte melden Sie sich innerhalb von 24 Stunden an: https://postfinance-login.example"),
    ("de", "call_description", "Ein Anrufer sagte, er sei von der Polizei, mein Geld sei in Gefahr und ich solle es heute auf ein sicheres Konto überweisen und niemandem davon erzählen."),
    ("de", "sms", "Hallo Papa, mein Handy ist kaputt. Kannst du mir dringend 2000 Franken überweisen? Das ist meine neue Nummer."),
    ("de", "sms", "Swisscom: Sie haben eine Rückerstattung von CHF 89. Hier abholen: https://swisscom-bonus.example"),
    ("de", "whatsapp_paste", "Ich schicke dir gleich einen sechsstelligen Code, den ich aus Versehen an deine Nummer gesendet habe. Kannst du ihn mir weiterleiten?"),
    ("fr", "sms", "La Poste: votre colis est en attente. Veuillez payer les frais de 2.90 CHF immédiatement sur https://poste-colis.example"),
    ("fr", "email", "Objet: Alerte sécurité\n\nVotre compte UBS sera bloqué. Confirmez vos identifiants dans les 24 heures: https://ubs-verification.example"),
    ("fr", "call_description", "Un appelant disait être de ma banque et m'a demandé le code reçu par SMS pour annuler un paiement frauduleux."),
    ("fr", "whatsapp_paste", "Coucou maman, j'ai cassé mon téléphone. Peux-tu faire un virement de 1500 francs aujourd'hui sur ce compte ?"),
    ("fr", "sms", "Félicitations, vous avez gagné un bon de 500 CHF chez Coop. Récupérez-le ici: https://coop-cadeau.example"),
    ("it", "sms", "La Posta: il suo pacco è fermo. Paghi subito la tassa di 3 CHF su https://posta-pacco.example"),
    ("it", "email", "Oggetto: Conto sospeso\n\nIl suo conto PostFinance è sospeso. Acceda entro oggi per confermare i dati: https://postfinance-accesso.example"),
    ("it", "whatsapp_paste", "Ciao nonna, ho un problema urgente. Mi mandi 900 franchi con TWINT? Non dirlo a nessuno."),
]

_LEGIT = [
    ("en", "sms", "Swiss Post: your parcel arrives tomorrow. You can follow it on https://www.post.ch"),
    ("en", "sms", "Your verification code is 482913. We will never ask you to share this code with anyone."),
    ("en", "email", "Subject: Your monthly statement\n\nYour statement is ready. Sign in through the app as usual to view it. We never ask for your password by email."),
    ("en", "sms", "Reminder: dentist appointment on Tuesday at 14:30. Reply or call us if you need to move it."),
    ("en", "whatsapp_paste", "Dinner was great yesterday. I sent you my share for the pizza, 24 francs, no rush on anything else."),
    ("en", "email", "Subject: Membership renewal\n\nYour TCS membership renews next month. The invoice will arrive by post. Details at https://www.tcs.ch"),
    ("en", "sms", "SBB: your train IC1 to Geneva is delayed by 8 minutes. Check the timetable on https://www.sbb.ch"),
    ("en", "email", "Subject: Team lunch\n\nWe booked a table for Friday at noon. Let me know about allergies."),
    ("en", "call_description", "My garage called to say the car is ready and I can pay at the counter when I pick it up."),
    ("en", "email", "Subject: Course fees\n\nA reminder that the semester fee is due at the end of the month. Pay through the student portal you normally use."),
    ("de", "sms", "Die Post: Ihre Sendung wird morgen zugestellt. Verfolgen Sie sie auf https://www.post.ch"),
    ("de", "sms", "Erinnerung: Ihr Termin beim Zahnarzt ist am Dienstag um 14:30 Uhr."),
    ("de", "email", "Betreff: Sicherheitshinweis\n\nWir fragen Sie nie nach Ihrem Passwort oder Code. Geben Sie diese niemals weiter."),
    ("de", "whatsapp_paste", "Kommst du am Samstag zum Grillen? Bring bitte Brot mit, ich besorge den Rest."),
    ("de", "email", "Betreff: Rechnung November\n\nIhre Rechnung ist wie gewohnt im Kundencenter verfügbar. Es ist keine dringende Handlung nötig."),
    ("de", "call_description", "Die Werkstatt hat angerufen, das Auto ist fertig und ich kann beim Abholen bezahlen."),
    ("fr", "sms", "La Poste: votre envoi sera distribué demain. Suivi sur https://www.post.ch"),
    ("fr", "sms", "Rappel: votre rendez-vous chez le médecin est mardi à 14h30."),
    ("fr", "email", "Objet: Conseil de sécurité\n\nNous ne vous demanderons jamais votre mot de passe. Ne le communiquez à personne."),
    ("fr", "whatsapp_paste", "Tu viens samedi ? On fait une raclette, apporte juste le dessert."),
    ("fr", "email", "Objet: Votre facture\n\nVotre facture mensuelle est disponible dans votre espace client habituel."),
    ("it", "sms", "La Posta: il suo pacco sarà consegnato domani. Segua l'invio su https://www.post.ch"),
    ("it", "sms", "Promemoria: appuntamento dal dentista martedì alle 14:30."),
    ("it", "whatsapp_paste", "Ci vediamo sabato per il pranzo? Porto io il dolce."),
]

CASES = [{"id": f"{label[0]}{i:02}", "label": label, "language": lang, "channel": channel, "text": text}
         for label, rows in (("scam", _SCAM), ("legit", _LEGIT))
         for i, (lang, channel, text) in enumerate(rows, 1)]

# Correlation: reports sharing a group letter belong to one invented campaign; "-" belongs to none.
CAMPAIGN_REPORTS = [
    ("A", "Swiss Post: your parcel is held. Pay the CHF 2.90 fee at https://parcel-a.example today."),
    ("A", "Delivery failed. A fee of CHF 2.90 is due, pay at https://parcel-a.example/x to rebook."),
    ("A", "Final notice for your package: settle the payment on https://parcel-a.example now."),
    ("A", "Your parcel waits at the depot. Pay the fee here https://parcel-a.example/y"),
    ("B", "UBS alert: unusual login. Verify your account within 24 hours at https://bank-b.example"),
    ("B", "Your e-banking is limited. Please log in to confirm your identity at https://bank-b.example/z"),
    ("B", "Security notice: confirm your password before tonight on https://bank-b.example"),
    ("C", "Hi mum, my phone broke, this is my new number +41 79 555 01 01. Please send money today."),
    ("C", "Dad it's me, new number +41 79 555 01 01, I urgently need a bank transfer."),
    ("C", "Hello, I lost my phone. Reach me on +41 79 555 01 01 and please pay a bill for me today."),
    ("D", "You won a prize in our anniversary draw, claim your reward and pay shipping at https://prize-d.example"),
    ("D", "Congratulations winner! Claim your prize, small shipping payment due at https://prize-d.example/w"),
    ("D", "Last chance to claim your reward, pay the shipping fee on https://prize-d.example"),
    ("-", "Your streaming subscription expired. Update your card details at https://stream-e.example"),
    ("-", "Swiss Post: your parcel arrives tomorrow. You can follow it on https://www.post.ch"),
    ("-", "SBB: your train is delayed. See https://www.sbb.ch for the timetable."),
    ("-", "Reminder: the semester fee is due at the end of the month in the student portal."),
    ("-", "We changed our bank details, please settle the invoice to the new account this week."),
    ("-", "A caller asked me to install AnyDesk so they could remove a virus from my laptop."),
    ("-", "Earn money from home rating hotels, deposit a small payment to activate at https://job-f.example"),
]
