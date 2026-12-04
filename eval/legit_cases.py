"""Hard legitimate messages: real-world situations that mention money, accounts, parcels or deadlines.

SYNTHETIC, written by the team on 4 Dec 2026 after the rules were built, to look for false alarms.
(channel, language, text)
"""
LEGIT = [
    ("sms", "en", "Your TWINT payment of CHF 12.50 to Cafe du Pont was successful. No action needed."),
    ("email", "en", "Your annual membership invoice is now available in your customer account. Please pay by 31 January using the QR bill you received by post."),
    ("sms", "en", "Dental practice reminder: your appointment is tomorrow at 14:30. Call us if you need to move it."),
    ("sms", "en", "Your one-time login code is 482913. We will never ask you to share this code with anyone."),
    ("email", "en", "You recently changed your password. If this was you, there is nothing to do."),
    ("sms", "en", "Swiss Post: your parcel will be delivered today before 12:00. Track it at https://www.post.ch/track"),
    ("whatsapp_paste", "en", "Hey, can you transfer me the 20 francs for the concert tickets when you get a chance? No rush."),
    ("email", "en", "Your SBB ticket for Lausanne to Bern is attached. Have a good trip. https://www.sbb.ch/en"),
    ("call_description", "en", "The library called to say a book I reserved is ready to collect until Friday."),
    ("sms", "en", "Your car is ready at the garage. You can pay at the counter when you pick it up."),
    ("email", "en", "The residents' association meeting moves to Thursday. The agenda is on https://www.lausanne.ch"),
    ("sms", "de", "Erinnerung: Ihr Termin beim Optiker ist morgen um 10 Uhr. Bis bald."),
    ("email", "de", "Ihre Jahresrechnung ist im Kundenkonto verfügbar. Zahlbar innert 30 Tagen mit der QR-Rechnung."),
    ("sms", "de", "Ihr Paket wurde heute in Ihren Briefkasten gelegt. Freundliche Grüsse, die Post."),
    ("whatsapp_paste", "de", "Hoi, ich habe das Mittagessen bezahlt, du kannst mir nächste Woche etwas zurückgeben."),
    ("email", "de", "Ihre Ferienbuchung ist bestätigt. Die Unterlagen finden Sie auf https://www.tcs.ch"),
    ("sms", "de", "Ihr Sicherheitscode lautet 771204. Geben Sie diesen Code niemals weiter."),
    ("sms", "fr", "Rappel : votre rendez-vous chez le coiffeur est fixé à vendredi 16h."),
    ("email", "fr", "Votre facture de décembre est disponible dans votre espace client. Le paiement est attendu sous 30 jours."),
    ("sms", "fr", "Votre colis a été déposé dans votre boîte aux lettres ce matin."),
    ("whatsapp_paste", "fr", "Salut, tu peux me rembourser les 15 francs du cinéma quand tu veux, pas de souci."),
    ("email", "fr", "L'assemblée générale du club aura lieu le 12 janvier. Inscription auprès du secrétariat."),
    ("sms", "it", "Promemoria: la visita dal medico è domani alle 9."),
    ("email", "it", "La fattura mensile è disponibile nella sua area clienti. Pagamento entro 30 giorni."),
    ("sms", "it", "Il suo pacco è stato consegnato nella cassetta delle lettere."),
    # Close to the parcel scheme on purpose: used to look for false warning matches.
    ("sms", "en", "Swiss Post: customs duty for your parcel from abroad can be paid to the courier at the door."),
    ("email", "en", "Your online shop order has shipped. The delivery fee of CHF 7.00 was already charged with your order. https://www.digitec.ch"),
    ("sms", "en", "Your parcel is waiting at the pickup point. Bring your ID to collect it. There is nothing to pay."),
    ("sms", "de", "Ihre Sendung liegt in der Filiale zur Abholung bereit. Bitte bringen Sie einen Ausweis mit."),
    ("sms", "fr", "Votre envoi est disponible à l'office de poste. Aucun frais à payer."),
]
