Spelling word lists for 22 languages

Each list keeps the licence of its makers. The lists are separate data files.
French, Italian, Russian, Dutch, Swedish, Persian and Romanian are the files Electron 45.8.2 publishes, made by the
Chromium project. German, Spanish, Turkish, Greek, Hebrew and Danish were converted on 1 January 2027 with Chromium's
convert_dict from https://github.com/wooorm/dictionaries/tree/8cfea406b505e4d7df52d5a19bce525df98c54ab/dictionaries
For Danish, the grammar notes after the words were left out first. No words were changed.
Czech, Indonesian, Korean, Norwegian, Polish, Brazilian Portuguese, Slovak, Ukrainian and Vietnamese were converted the
same way from the packages of Ubuntu 24.04 (hunspell-ko 0.7.94-2, the others 1:24.2.1-1 of libreoffice-dictionaries). For
Ukrainian, the line that lets the checker pass over stress marks was left out, because the converter cannot read it.
Source files: https://github.com/conz20/Brightdesk-Localization/tree/main/resources/spelling-sources (also at https://chromium.googlesource.com/chromium/deps/hunspell_dictionaries/+/7829d0c2864eb4a17d3d28e09160621ed1f76728)
The full licence texts are in LICENSE-electron-dictionaries.txt and LICENSES-more-languages.txt.

==============================================================================
French (fr-FR-3-0.bdic) - MPL-2.0
==============================================================================

Source
======
http://www.dicollecte.org/download.php

Table of contents
=================
README_dict_fr.txt

README_dict_fr.txt
==================
_______________________________________________________________________________

   DICTIONNAIRES ORTHOGRAPHIQUES FRANÇAIS
   version 4.8

   Olivier R. - dicollecte<at>free<dot>fr
   Dicollecte : http://www.dicollecte.org/

   Licence :
   * MPL : Mozilla Public License
     version 2.0  --  http://www.mozilla.org/MPL/2.0/

   Ce dictionnaire ne peut fonctionner qu’avec un logiciel utilisant le
   correcteur Hunspell : OpenOffice.org 3.2+, Firefox 4+, Thunderbird 5+

   Principaux contributeurs :
   - Sylvain P. ;
   - Laurent Dubois ;
   - Jean-Luc T. ;
   - Pierre Poisson ;
   - Dominique Pellé ;
   - Pierre-Yves ;
   - Leywen ;
   - Romain Muller et Serge Bibauw, de l’association RENOUVO, grâce à qui
     la nouvelle orthographe et ses anciennes variantes ont pu être établies ;
   - Chantal Contant, pour ses recherches sur la réforme de 1990 ;
   - Benoît Sagot, qui nous a autorisé à comparer notre lexique avec Lefff,
     ce qui a mis en évidence des dizaines d’erreurs d’étiquetage grammatical ;
   - Philipp Burgess, pour la normalisation Unicode avec Hunspell.

   Merci aussi à tous ceux qui ont apporté leur pierre à l’édifice.
   http://www.dicollecte.org/members.php?prj=fr

   Pour participer à l’amélioration du dictionnaire, allez sur :
   http://www.dicollecte.org/home.php?prj=fr

_______________________________________________________________________________

   À propos des différents dictionnaires français
_______________________________________________________________________________

   En 1990, le Conseil supérieur à la langue française et l’Académie française
   ont proposé une réforme de l’orthographe qui concerne plusieurs milliers de
   mots. L’emploi des nouvelles graphies n’est pas obligatoire. Les anciennes
   comme les nouvelles sont considérées comme correctes.

   Pour en savoir plus sur la réforme de 1990 :
   http://www.renouvo.org/regles.php
   http://www.orthographe-recommandee.info/

   Malgré les rectifications modestes apportées par cette réforme, la nouvelle
   orthographe suscite beaucoup de polémiques. Afin de satisfaire les exigences
   de chacun, quatre dictionnaires existent, respectant différemment cette
   réforme.

    Dictionnaire «Moderne»  [recommandé]
        Ce dictionnaire propose une sélection des graphies classiques et
        réformées, suivant la lente évolution de l’orthographe actuelle. Ce
        dictionnaire contient les graphies les moins polémiques de la réforme.

    Dictionnaire «Classique»
        Ce dictionnaire est une extension du dictionnaire «Moderne» et propose
        en sus des graphies alternatives, parfois encore très usitées, parfois
        tombées en désuétude.

    Dictionnaire «Réforme 1990»
        Ce dictionnaire ne connaît que les graphies nouvelles des mots concernés
        par la réforme de 1990.

    Dictionnaire «Toutes variantes»
        Ce dictionnaire contient les nouvelles et les anciennes graphies des
        mots concernés par la réforme de 1990.

==============================================================================
Italian (it-IT-3-0.bdic) - GPL-2.0-or-later
==============================================================================

Version 2.2 (21/05/2005) (dd/mm/yyyy)

For English Readers: please see the text at the end of this document

**********************************
***********  Italiano  ***********
**********************************

Il dizionario italiano

SOMMARIO

1. Licenza
2. Avvertenze importanti (leggere assolutamente)
3. Modalità d'installazione in OpenOffice.org
4. Integrazione con altri prodotti
5. Altri correttori ortografici che fanno uso di questo dizionario
6. Ringraziamenti


**********
1. Licenza

Il file affix e il dizionario italiano per il correttore ortografico MySpell usato da OpenOffice.org sono rilasciati da Davide Prina davideprina<at>yahoo<dot>com (sostituire <at> con @ e <dot> con . per il contatto via email) sotto i termini e le condizioni della GNU General Public License (GPL) versione 2.0 o successiva. Una volta accettata la licenza per l'uso, la distribuzione e la modifica di questo prodotto, l'accettante dovrà rispettare tutti i termini e le condizioni riportate nella licenza scelta.

La copia della licenza applicabile a questo lavoro è disponibile presso il sito del progetto GNU:

http://www.gnu.org/


************************************************
2. Avvertenze importanti (leggere assolutamente)

A partire da OpenOffice.org 1.1, il dizionario italiano per la correzione ortografica è direttamente integrato nella suite e perciò non necessita più di alcuna installazione manuale. L'unico problema è che non è aggiornato all'ultima versione e quindi è consigliato effettuare l'aggiornamento manuale o automatico ad ogni nuova versione rilasciata, come è indicato di seguito.

È opportuno verificare che il dizionario sia attivo, selezionando dalla barra dei menù Strumenti->Opzioni->Impostazione Lingua->Lingue e controllando che sotto lingue standard/Occidentale, l'opzione di scelta "Italiano (Italia)" sia selezionata e abbia al suo fianco un segno di spunta sormontato dalle lettere ABC.

Nel caso il correttore non risultasse attivo, è sufficiente scegliere dalla barra dei menù Strumenti->Opzioni->Impostazione Lingua->Linguistica e dopo avere premuto sul pulsante "Modifica" della finestra di dialogo, attivarlo seleziondo l'apposita voce.

Se tuttavia il correttore non risultasse ancora attivo o nell'eventualità che si voglia aggiornare la versione del dizionario installata è possibile utilizzare le procedure di installazione indicate oltre.


*****************************************************************************
3. Modalità d'installazione (procedura corretta a partire dalla version 641c)

Esistono principalmente due modalità per installare il dizionario italiano :

a) in automatico, grazie a due comodi installer creati da membri della comunità che si occupano di tutte le fasi dell'installazione.

Nota: non è detto che l'aggiornamento automatico prelevi l'ultima versione del dizionario, in alcuni casi potrebbe addirittura installare una versione più vecchia rispetto a quella presente sul proprio sistema

La versione per MS Windows si trova su

http://www.ooodocs.org/dictinstall/

Mentre la versione per Linux è reperibile presso

http://www.deadletterdrop.worldonline.co.uk/OOo/

oppure

http://ooodi.sourceforge.net/

b) manualmente
I nuovi dizionari sono scaricabili da qui: http://sourceforge.net/projects/linguistico/

Scompattate il file compresso (.zip, tar.gz, bzip,...) nella directory/cartella corretta; tale directory dipende dal sistema operativo usato e dalla propria versione di OOo (per visualizzare la propria versione è sufficiente aprire un documento di OOo, aprire il menù ? e selezionare la voce "Informazioni su OpenOffice.org ...)

Per Debian GNU/Linux: /usr/share/myspell/dict

Per le versioni ufficiali Sun:
* per le versioni maggiori o uguale alla 1.0.1 la directory su windows è: <Directory di installazione di OpenOffice.org>/share/dict/ooo
* per le versioni inferiori alla versione 1.0.1 la directory è: <Directory di installazione di OpenOffice.org>/user/wordbook/

Se il vostro sistema operativo è differente e/o non riuscite a trovare la directory in cui effettuare l'installazione, allora è possibile cercare il file dictionary.lst; la directory dove trovare questo file è quella in cui dovete installare il dizionario.

Aprite in un qualsiasi editor di testo il file dictionary.lst che troverete nella cartella citata precedentemente, in modo da poter inserire il codice della lingua e della regione che vi interessa.

Per esempio:
nel vostro editor di testo aggiungete questa linea al file dictionary.lst:

DICT it IT it_IT

ATTENZIONE: la riga sopra indicata non deve iniziare con il simbolo #, altrimenti l'istruzione è commentata e di conseguenza non è eseguita. È indispensabile che siano rispettati i caratteri maiuscoli e minuscoli come riportato nell'esempio, altrimenti non funziona. Inoltre è consigliabile controllare che tale riga sia presente una sola volta nel file, altrimenti il dizionario verrà caricato più volte (una volta per ogni riga presente) causando uno spreco di memoria RAM e l'inconveniente di fornire più volte gli stessi suggerimenti alle parole errate.

Quindi salvate il file con le vostre modifiche. I significati dei vari campi sono:

Campo 1: Tipo di stringa: "DICT" , al momento è l'unica voce disponibile.
Campo 2: Codice linguistico "it" o "de" o "en" ... (vedi Codici Linguistici ISO)
Campo 3: Codice Regionale "IT" o"DE" o "US" ... (vedi Codici Regionali ISO)
Campo 4: Il nome del dizionario da utilizzare "it_IT" o "it_CH" o ... (senza aggiungere le estensioni .aff o .dic dei files. Questa voce è particolarmente utile se vogliamo creare i nostri dizionari specializzati. Per esempio it_INFORMATICA o it_DIRITTO. Sarà sufficiente aggiungere un'altra linea al file dictionary.lst cambiando solo il nome del dizionario e il correttore ortografico di OpenOffice.org controllerà i vostri documenti usando in successione tutti i dizionari elencati e presenti nella cartella wordbook per la lingua italiana).

Ora è necessario chiudere tutte le applicazione di OpenOffice.org attive, compreso il quick start. Questo passo serve per permettere ad OOo di vedere le modifiche apportate e di utilizzarle.

Successivamente :

1) Aprite un nuovo documento di OpenOffice.org e scegliete dalla barra dei menù il comando:
Strumenti->Opzioni->Impostazioni Lingua->Lingue (Tools->Options->Language settings->Languages nella versione inglese)
2) Impostate nell'elenco a discesa che vedete sulla destra la lingua italiana quale linguaggio di default per i vostri documenti
3)selezionando l'elemento Linguistica (Writing Aids)che troverete nella sezione Impostazioni Lingua (Language Settings) e premendo il tasto di modifica della sezione Moduli Linguistici Disponibili (Available language modules) collocato sulla destra della finestra di dialogo, potrete accedere alla sezione che vi permetterà di impostare il correttore in italiano. Sarà sufficiente scegliere la nostra lingua dall'elenco a discesa che mostra tutti i dizionari disponibili nella Suite, facendo attenzione a selezionare con un segno di spunta, la funzione di correzione ortografica nel riquadro immediatamente sottostante l'elenco a discesa.

Attenzione: La denominazione dei comandi di menù o delle finestre può subire un cambiamento o la loro collocazione può essere modificata nel passaggio da una versione ad un'altra.

Attenzione: gli utenti di OpenOffice.org per MS Windows, devono riavviare anche il quickstarter della Suite, la piccola icona con i gabbiani (versione 1.0) che dovrebbe apparire sulla System Tray nell'angolo in basso a destra dello schermo, proprio a fianco dell'orologio di sistema. È sufficiente cliccare col tasto destro del mouse sull'icona e scegliere esci o exit dal menù di contesto. Successivamente, si dovrà effettuare l'installazione del dizionario, mantenendo disattivato il quickstarter durante tutta la procedura, chiudere il documento dal quale si sono modificate le opzioni generali e riaprirne uno nuovo per verificare il funzionamento del correttore italiano.

Questo è tutto, il correttore ortografico in italiano dovrebbe funzionare in modo adeguato.


**********************************
4. Integrazione con altri prodotti

Il dizionario italiano può essere usato con vari programmi.
Qui di seguito ne vengono riportati alcuni:
* OpenOffice.org: in modo nativo
  Caratteristiche: controllo ortografico durante la digitazione o su richiesta
  http://it.openoffice.org

* Mozilla-ThunderBird: in modo nativo
  Caratteristiche: controllo ortografico solo su richiesta)
  http://www.mozilla.org/products/thunderbird/
* Mozilla con il client di posta: in modo nativo
  Caratteristiche: controllo ortografico solo su richiesta
  http://www.mozilla.org
* Mozilla-FireFox: con l'estensione SpellBound
  Caratteristiche: controllo ortografico durante la digitazione o su richiesta
  Nota: il dizionario è installato in una directory differente
  http://spellbound.sourceforge.net/
* Mozilla-ThunderBird: con l'estensione Thunderbird In-Line SpellChecker
  Caratteristiche: controllo ortografico durante la digitazione
  http://www.supportware.net/mozilla/#ext8
Nota: è possibile scaricarsi i dizionari anche dal sito di mozilla (ma non è detto che siano aggiornati all'ultima versione): http://www.mozdev.org/

* ...


******************************************************************
5. Altri correttori ortografici che fanno uso di questo dizionario

Questo dizionario può essere usato dai seguenti programmi di correzione ortografica:
* MySpell. http://lingucomponent.openoffice.org/
* Aspell. http://aspell.net/


************************************************
6. Ringraziamenti (aggiornato al 20 Luglio 2003)

Gli utenti di un elaboratore di testi, come di qualunque altra applicazione software che utilizzi un correttore ortografico, spesso sottovalutano il lavoro necessario per produrre questo strumento fondamentale. I problemi sono molti: la lingua italiana non è statica, ma in continua evoluzione; semplici errori di digitazione in un dizionario digitale possono portare a gravi conseguenze sul funzionamento del correttore; ciò che si usa correntemente nella lingua parlata non sempre è corretto in quella scritta.

Proprio per ovviare a tali difficoltà, i volontari della Comunità OpenOffice.org hanno partecipato attivamente al controllo di qualità del contenuto dell'attuale dizionario per la correzione ortografica. Con questa sezione si vuole rendere merito a tutti coloro che hanno collaborato in questa attività.

È possibile vedere l'elenco dei volontari all'interno del file thanks.txt


**********************************
***********  English  ************
**********************************

The Italian dictionary.

INDEX

1. License
2. Warnings (to read absolutely)
3. How to install it in OpenOffice.org
4. Others product that can use this dictionary
5. Other spell checking program that can use this dictionary
6. Thanks


**********
1. License

The Italian dictionary and affix file for the MySpell spell-checker used by OpenOffice.org are released by Davide Prina davideprina<at>yahoo<dot>com (please change <at> with @ and <dot> with . in order to contact the authors) under the terms and conditions of the GNU General Public License (GPL) version 2.0 or above. The user, distributor and/or programmer after accept this license when he/she uses, distributes and/or modifies these files. He/she must agree with every term and condition included in the chosen license.

A copy of the licenses applicable to this work is available at:

http://www.gnu.org/


********************************
2. Warnings (to read absolutely)

Warning: Since the release of OpenOffice.org 1.1 the Italian dictionary is directly integrated into the applications and so it doesn't need any manual installation. Probably in OpenOffice.org there is not the last version so it is better to install it as show below. It is a good norm to verify that the dictionary has been activate. You can do so simply by selecting from the menu bar Tools->Options->Language Settings->Languages and by checking that the item "Italian (italy)" is selected and a slash with the letters ABC is displayed to its side.

If the dictionary is not activated yet, you can perform this action by selecting from the menu bar Tools->Options->Language Settings->Writing Aids and by clicking on the "Edit..." button you will find in the dialog window. In the new dialog that will appear, you can activate the dictionary.

In the case the dictionary doesn't still work or you wish to upgarde the version of your installed dictionary you can follow the procedures explained below.


**************************************
3. How to install it in OpenOffice.org

Note: new dictionary versions are avaiable from here: http://sourceforge.net/projects/linguistico/

a)	To install these dictionaries in OOo build 641c and greater:
  A.	Unzip the dictionary files, *.aff and *.dic,
		into your <OpenOffice.org>\user\wordbook\*.*  directory

Attention: since OpenOffice.org 1.0.1 the right folder for the dictionary is <OpenOffice.org>\share\dict\ooo

  B.	Edit the dictionary.lst file that is in that same directory
		using any text editor to register a dictionary for a specific
		locale (the same dictionary can be registered for multiple locales).

For example:
To add the it_IT.zip dictionary under the Italian (Italy) locale to OOo you would:
cd <OpenOffice.org641>\user\wordbook (or <OpenOffice.org>\share\dict\ooo)
unzip it_IT.zip


b)		And then, using any text editor, add the following line to dictionary.lst:
		DICT it IT it_IT

This line tells OOo to register the affix file it_IT.aff and the wordlist it_IT.dic
to the locale it IT, which is Italian (Italy). The specific fields of this line are:

Field 1: Entry Type "DICT" is the only supported entry type so far
Field 2: Language code from Locale "en" or "it" or "pt" ...
				(see {ISO Language Code} page)
Field 3: Country code from Locale "IT"  ...
				(see {ISO Country Code} page)
Field 4: Root name of Dictionary "italian" or "it_it"  ...
				(do not add the .aff or .dic extensions to the name)


c) Start up OpenOffice.org. and go to:

Tools->Options->LanguageSettings->WritingAids

Hit "Edit" and use the pull down menu to select your locale, Italy,
and then make sure to check the MySpell SpellChecker for that locale.

That it! Your dictionary is installed and registered for that language.


**********************************************
4. Others product that can use this dictionary

The Italian dictionary can be used with many programs.
Here is some programs that can use this dictionary:

* OpenOffice.org
  spell checking when you type or upon request
  http://it.openoffice.org

* Mozilla-ThunderBird
  spell checking only upon request
  http://www.mozilla.org/products/thunderbird/
* Mozilla con il client di posta: in modo nativo
  spell checking only upon request
  http://www.mozilla.org
* Mozilla-FireFox: with SpellBound extension
  spell checking when you type or upon request
  Note: the dictionary is installed under a different directory
  http://spellbound.sourceforge.net/
* Mozilla-ThunderBird: with "Thunderbird In-Line SpellChecker" extension
  spell checking when you type
  http://www.supportware.net/mozilla/#ext8
Note: you can download dictionary at mozilla site: http://www.mozdev.org/

* ...


************************************************************
5. Other spell checking program that can use this dictionary

This dictionary can be used with different spell checking programs:
* MySpell. http://lingucomponent.openoffice.org/
* Aspell. http://aspell.net/


*********
6. Thanks

The users of a word processor, like of whatever application that utilizes a spell checker, often underestimate the work needed to produce this basic tool. There are a lot of problems: the Italian language is not static, but always evolving; simple misspelled words in a digital dictionary can cause several problems to the spell checker; what is commonly used in the spoken language, it is not always right in the written one.

Just to overcome such difficulties, the volunteers of the OpenOffice.org Community have actively took part into the quality check of this dictionary content. With this section, we want to give the right credit to all people who have collaborated in this activity.

You can read the volunteers names in the file thanks.txt

==============================================================================
Russian (ru-RU-3-0.bdic) - BSD-3-Clause
==============================================================================

Source
======
http://extensions.services.openoffice.org/project/dict_ru_RU

Table of contents
=================
LICENSE
README
README.koi

LICENSE
=======
* Copyright (c) 1997-2008, Alexander I. Lebedev

All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions
are met:
* Redistributions of source code must retain the above copyright
  notice, this list of conditions and the following disclaimer.
* Redistributions in binary form must reproduce the above copyright
  notice, this list of conditions and the following disclaimer in the
  documentation and/or other materials provided with the distribution.
* Modified versions must be clearly marked as such.
* The name of Alexander I. Lebedev may not be used to endorse or promote
  products derived from this software without specific prior written
  permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE
ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE
LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR
CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF
SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS
INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN
CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE)
ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE
POSSIBILITY OF SUCH DAMAGE.

README
======

	New Russian dictionaries for ispell (version 0.99g5)

Author:
	Alexander Lebedev (http://scon155.phys.msu.su/eng/lebedev.html)
Primary-site:
	ftp://scon155.phys.msu.su/pub/russian/ispell/rus-ispell.tar.gz

This package contains a few lists of Russian words and an affix file to
be used with a well-known ispell spelling checker.  It may be especially
useful for UNIX users.  However, as the package supports five different
character sets used for Russian, it may be of interest for DOS, OS/2
and Windows users too.

The word lists are based on the list collected about ten years ago by
Neal Dalton.  After removing mistaken words and adding many new rules
and words, the dictionaries contain now over 139,000 basic words and
produce over 1,367,000 related words (compared to 52,000 words in Neal's
version and 952,000 words in the dictionary by K. Knizhnik).

This package seems to be the only one that supports the right spelling
of words with the Russian letter 'yo' (other dictionaries simply
replace the letter 'yo' by 'ye').

Further detailed documentation on the package is in Russian (koi8-r
character set) in README.koi file.


README.koi
==========

		   óÌÏ×ÁÒØ ÒÕÓÓËÏÇÏ ÑÚÙËÁ ÄÌÑ ispell

			    ÷ÅÒÓÉÑ - 0.99g5
      á×ÔÏÒ: áÌÅËÓÁÎÄÒ ìÅÂÅÄÅ× (http://scon155.phys.msu.su/~swan/)

ðÒÅÄÌÁÇÁÅÍÙÊ ÏÒÆÏÇÒÁÆÉÞÅÓËÉÊ ÓÌÏ×ÁÒØ ÒÕÓÓËÏÇÏ ÑÚÙËÁ ÐÒÅÄÓÔÁ×ÌÑÅÔ ÉÎÔÅÒÅÓ
ÐÒÅÖÄÅ ×ÓÅÇÏ ÄÌÑ ÐÏÌØÚÏ×ÁÔÅÌÅÊ ÓÉÓÔÅÍÙ UNIX, × ËÏÔÏÒÏÊ ÎÁÂÏÒ ÓÒÅÄÓÔ× ÄÌÑ
ÐÒÏ×ÅÒËÉ ÐÒÁ×ÏÐÉÓÁÎÉÑ ×ÅÓØÍÁ ÏÇÒÁÎÉÞÅÎ.  ïÄÎÁËÏ ÓÌÏ×ÁÒØ ÍÏÖÅÔ ÂÙÔØ
ÐÏÌÅÚÅÎ É ÄÌÑ ÐÏÌØÚÏ×ÁÔÅÌÅÊ, ÒÁÂÏÔÁÀÝÉÈ × ÏÐÅÒÁÃÉÏÎÎÙÈ ÓÉÓÔÅÍÁÈ Windows,
DOS É OS/2, ÐÏÓËÏÌØËÕ ÓÌÏ×ÁÒØ ÐÏÄÄÅÒÖÉ×ÁÅÔ ÐÑÔØ ÒÁÚÌÉÞÎÙÈ ËÏÄÉÒÏ×ÏË ÒÕÓÓËÉÈ
ÂÕË× (ÓÍ. ÎÉÖÅ).  ÷ÓÔÒÏÅÎÎÙÅ × ispell ÆÕÎËÃÉÉ ÐÏÚ×ÏÌÑÀÔ ÓÞÉÔÁÔØ ÅÇÏ ÕÄÏÂÎÙÍ
ÓÒÅÄÓÔ×ÏÍ ÄÌÑ ÒÁÂÏÔÙ Ó ÔÅËÓÔÁÍÉ, ÐÏÄÇÏÔÏ×ÌÅÎÎÙÍÉ × ÒÅÄÁËÔÏÒÅ TeX, Á ÔÁËÖÅ
Ó ÆÁÊÌÁÍÉ × ÆÏÒÍÁÔÅ HTML. ÷ÁÒÉÁÎÔ ÓÌÏ×ÁÒÑ Ó ÎÁÂÏÒÏÍ ÓÌÏ× É affix-ÆÁÊÌÏÍ,
ÐÏÄÇÏÔÏ×ÌÅÎÎÙÍÉ ÄÌÑ ÐÒÏÇÒÁÍÍÙ MySpell, ÉÓÐÏÌØÚÕÅÔÓÑ ÄÌÑ ÐÒÏ×ÅÒËÉ ÏÒÆÏÇÒÁÆÉÉ
× ÓÉÓÔÅÍÅ OpenOffice.  ëÒÏÍÅ ÜÔÏÇÏ, ÓÌÏ×ÁÒØ ÍÏÖÅÔ ÉÓÐÏÌØÚÏ×ÁÔØÓÑ ×
ÌÏËÁÌØÎÙÈ É ÇÌÏÂÁÌØÎÙÈ ÐÏÉÓËÏ×ÙÈ ÓÉÓÔÅÍÁÈ, ÓÔÒÏÑÝÉÈÓÑ ÎÁ ÏÓÎÏ×Å ÐÒÏÇÒÁÍÍ,
ÐÏÄÏÂÎÙÈ HTDig É ASPseek.

éÓÔÏÒÉÞÅÓËÉ ÐÒÅÄÌÁÇÁÅÍÙÊ ÓÌÏ×ÁÒØ ×ÏÚÎÉË ÉÚ ÎÅÂÏÌØÛÏÇÏ ÓÌÏ×ÁÒÑ ÒÕÓÓËÏÇÏ
ÑÚÙËÁ ÄÌÑ ispell, ÓÏÓÔÁ×ÌÅÎÎÏÇÏ îÉÌÏÍ äÁÌÔÏÎÏÍ (Neal Dalton) × 1992 Ç.
ÎÁ ÏÓÎÏ×Å ÔÅËÓÔÏ×, ËÏÔÏÒÙÅ Á×ÔÏÒ ÎÁÛÅÌ × éÎÔÅÒÎÅÔ.  óÌÏ×ÁÒØ äÁÌÔÏÎÁ ÂÙÌ
ÏÞÅÎØ ÎÅÂÏÌØÛÉÍ (×ÓÅÇÏ 52 ÔÙÓÑÞÉ ÓÌÏ×ÏÆÏÒÍ), ÓÏÄÅÒÖÁÌ ÂÏÌØÛÏÅ ÞÉÓÌÏ
ÏÛÉÂÏË (ÂÏÌÅÅ 8% ÓÌÏ×) É ÉÍÅÌ ÓÌÁÂÏ ÒÁÚ×ÉÔÙÊ ÆÁÊÌ ÐÒÅÏÂÒÁÚÏ×ÁÎÉÑ
ÏËÏÎÞÁÎÉÊ ÓÌÏ× (affix-ÆÁÊÌ).

îÁ ÐÅÒ×ÏÍ ÜÔÁÐÅ (ÒÁÂÏÔÁ ÂÙÌÁ ÎÁÞÁÔÁ × ËÏÎÃÅ 1997 ÇÏÄÁ) × affix-ÆÁÊÌ
ÓÌÏ×ÁÒÑ ÂÙÌÉ ÄÏÂÁ×ÌÅÎÙ ÏÔÓÕÔÓÔ×Ï×Á×ÛÉÅ × ÎÅÍ ÐÒÁ×ÉÌÁ ÏÂÒÁÚÏ×ÁÎÉÑ ÆÏÒÍ
ÓÕÝÅÓÔ×ÉÔÅÌØÎÙÈ, ÐÒÉÌÁÇÁÔÅÌØÎÙÈ, ÐÒÉÞÁÓÔÉÊ, ÎÁÒÅÞÉÊ, ÉÚÍÅÎÅÎÙ ÐÒÁ×ÉÌÁ
ÆÏÒÍÉÒÏ×ÁÎÉÑ ÏËÏÎÞÁÎÉÊ ÇÌÁÇÏÌÏ×, ÔÁË ÞÔÏ affix-ÆÁÊÌ ÍÏÖÎÏ ÓÞÉÔÁÔØ ÓÏÚÄÁÎÎÙÍ
ÚÁÎÏ×Ï.  ïÓÎÏ×ÎÙÍ ÐÏÄÈÏÄÏÍ, ÐÏÌÏÖÅÎÎÙÍ × ÏÓÎÏ×Õ ÎÁÓÔÏÑÝÅÇÏ ÓÌÏ×ÁÒÑ, ÂÙÌÏ
ÉÓÐÏÌØÚÏ×ÁÎÉÅ ÎÏÒÍÁÌÉÚÏ×ÁÎÎÏÊ ÆÏÒÍÙ ÓÌÏ×Á É ÐÒÁ×ÉÌ ÓÌÏ×ÏÉÚÍÅÎÅÎÉÑ,
ÏÔ×ÅÞÁÀÝÉÈ ÇÒÁÍÍÁÔÉËÅ ÒÕÓÓËÏÇÏ ÑÚÙËÁ, Á ÎÅ ÔÒÁÄÉÃÉÏÎÎÏÅ ÉÓÐÏÌØÚÏ×ÁÎÉÅ
ÐÒÏÇÒÁÍÍÙ munchlist ÄÌÑ ÓÏÚÄÁÎÉÑ ÓÌÏ×ÁÒÅÊ ÄÌÑ ispell.  ðÏ ÜÔÏÊ ÐÒÉÞÉÎÅ
ÜÔÏÔ ÓÌÏ×ÁÒØ ÏÄÎÏ×ÒÅÍÅÎÎÏ ÓÏÄÅÒÖÉÔ É ×ÁÖÎÕÀ ÉÎÆÏÒÍÁÃÉÀ Ï ÍÏÒÆÏÌÏÇÉÉ ÓÌÏ×,
ËÏÔÏÒÁÑ ÎÅÏÂÈÏÄÉÍÁ ÄÌÑ ÓÏ×ÒÅÍÅÎÎÙÈ ÒÕÓÓËÏÑÚÙÞÎÙÈ ÐÏÉÓËÏ×ÙÈ ÓÉÓÔÅÍ.  ðÒÉ
×ÙÞÉÔËÅ ÓÌÏ×ÁÒÑ äÁÌÔÏÎÁ ËÏÎËÒÅÔÎÙÅ ÓÌÏ×Á ÂÙÌÉ ÐÒÉ×ÅÄÅÎÙ Ë ÎÏÒÍÁÌÉÚÏ×ÁÎÎÏÊ
ÆÏÒÍÅ É ÉÚ ÓÌÏ×ÁÒÑ ÂÙÌÏ ÉÓËÌÀÞÅÎÏ ÂÏÌØÛÉÎÓÔ×Ï ÏÛÉÂÏÞÎÙÈ ÓÌÏ×.  îÁ ÜÔÏÍ
ÜÔÁÐÅ ÒÁÂÏÔÙ ÍÎÏÊ ÉÓÐÏÌØÚÏ×ÁÌÓÑ ÏÒÆÏÇÒÁÆÉÞÅÓËÉÊ ÓÌÏ×ÁÒØ ÒÕÓÓËÏÇÏ ÑÚÙËÁ,
×ÙÐÕÝÅÎÎÙÊ éÎÓÔÉÔÕÔÏÍ ÒÕÓÓËÏÇÏ ÑÚÙËÁ áî óóóò × 1991 Ç.  ïÄÎÏ×ÒÅÍÅÎÎÏ ×
ÓÌÏ×ÁÒØ ÂÙÌÏ ÄÏÂÁ×ÌÅÎÏ ÂÏÌØÛÏÅ ÞÉÓÌÏ ÓÌÏ×, ×ÚÑÔÙÈ ÉÚ ÔÅÈÎÉÞÅÓËÉÈ É
ÌÉÔÅÒÁÔÕÒÎÙÈ ÔÅËÓÔÏ×.

îÁ ×ÔÏÒÏÍ ÜÔÁÐÅ ×ÓÅ ÉÍÅÀÝÉÅÓÑ × ÓÌÏ×ÁÒÅ ÓÌÏ×Á ÂÙÌÉ ÐÅÒÅÐÒÏ×ÅÒÅÎÙ Ó
ÐÏÍÏÝØÀ ÜÌÅËÔÒÏÎÎÏÇÏ ÏÒÆÏÇÒÁÆÉÞÅÓËÏÇÏ ÓÌÏ×ÁÒÑ "ëÏÒÒÅËÔÏÒ" (120 ÔÙÓÑÞ
ÓÌÏ×), Á ÏÂÎÁÒÕÖÅÎÎÙÅ ÒÁÓÈÏÖÄÅÎÉÑ ×Ù×ÅÒÅÎÙ ÐÏ ÏÒÆÏÇÒÁÆÉÞÅÓËÏÍÕ ÓÌÏ×ÁÒÀ
ÒÕÓÓËÏÇÏ ÑÚÙËÁ, ÓÐÒÁ×ÏÞÎÉËÕ úÁÌÉÚÎÑËÁ ("çÒÁÍÍÁÔÉÞÅÓËÉÊ ÓÌÏ×ÁÒØ ÒÕÓÓËÏÇÏ
ÑÚÙËÁ: ÓÌÏ×ÏÉÚÍÅÎÅÎÉÅ", 100 ÔÙÓÑÞ ÓÌÏ×) É "ó×ÏÄÎÏÍÕ ÓÌÏ×ÁÒÀ ÓÏ×ÒÅÍÅÎÎÏÊ
ÒÕÓÓËÏÊ ÌÅËÓÉËÉ" (170 ÔÙÓÑÞ ÓÌÏ×).

÷ÓÅ ÎÏ×ÙÅ ÓÌÏ×Á, ÄÏÂÁ×ÌÑÅÍÙÅ × ÓÌÏ×ÁÒØ ÐÏÓÌÅ ÜÔÏÇÏ, ÐÒÏÈÏÄÑÔ ÐÒÏ×ÅÒËÕ
Ó ÐÏÍÏÝØÀ ÕËÁÚÁÎÎÙÈ ×ÙÛÅ ÏÒÆÏÇÒÁÆÉÞÅÓËÉÈ ÓÌÏ×ÁÒÅÊ (× ÓÐÅÃÉÁÌØÎÙÈ
ÏÂÌÁÓÔÑÈ -- ÜÎÃÉËÌÏÐÅÄÉÊ) É Ó ÐÏÍÏÝØÀ ÎÏ×ÏÇÏ ÉÚÄÁÎÉÑ "òÕÓÓËÏÇÏ
ÏÒÆÏÇÒÁÆÉÞÅÓËÏÇÏ ÓÌÏ×ÁÒÑ" ÐÏÄ ÒÅÄÁËÃÉÅÊ ìÏÐÁÔÉÎÁ (160 ÔÙÓÑÞ ÓÌÏ×).
óÌÏ×Á, ÏÔÓÕÔÓÔ×ÕÀÝÉÅ × ÜÔÉÈ ÉÚÄÁÎÉÑÈ, ÄÏÂÁ×ÌÑÀÔÓÑ ÅÓÌÉ ÏÎÉ ÄÅÊÓÔ×ÉÔÅÌØÎÏ
ÛÉÒÏËÏ ÉÓÐÏÌØÚÕÀÔÓÑ É × ÉÈ ÎÁÐÉÓÁÎÉÉ ÎÅÔ ÎÉËÁËÉÈ ÓÏÍÎÅÎÉÊ.  ÷ ÎÁÓÔÏÑÝÅÊ
×ÅÒÓÉÉ ÏÂßÅÍ ÓÌÏ×ÁÒÑ ÓÏÓÔÁ×ÌÑÅÔ ÂÏÌÅÅ 139 ÔÙÓÑÞ ÂÁÚÏ×ÙÈ ÓÌÏ×, Á ÐÏÌÎÏÅ
ÞÉÓÌÏ ÏÂÒÁÚÕÅÍÙÈ ÉÚ ÎÉÈ ÓÌÏ×ÏÆÏÒÍ ÐÒÅ×ÙÛÁÅÔ 1.367 ÍÉÌÌÉÏÎÁ (ÐÒÏÔÉ× 52 ÔÙÓÑÞ
× ÓÌÏ×ÁÒÅ îÉÌÁ äÁÌÔÏÎÁ É 952 ÔÙÓÑÞ ÓÌÏ× × ÉÍÅÀÝÉÍÓÑ × Ó×ÏÂÏÄÎÏÍ ÄÏÓÔÕÐÅ
× éÎÔÅÒÎÅÔ ÓÌÏ×ÁÒÅ ëÏÎÓÔÁÎÔÉÎÁ ëÎÉÖÎÉËÁ, × ËÏÔÏÒÏÍ, ËÁË ÏËÁÚÁÌÏÓØ ÐÒÉ
×ÙÂÏÒÏÞÎÏÊ ÐÒÏ×ÅÒËÅ, ÓÏÄÅÒÖÉÔÓÑ 6% ÏÛÉÂÏÞÎÙÈ ÓÌÏ×).

ïÔÌÉÞÉÔÅÌØÎÏÊ ÞÅÒÔÏÊ ÄÁÎÎÏÇÏ ÓÌÏ×ÁÒÑ ÏÔ ×ÓÅÈ ÉÚ×ÅÓÔÎÙÈ Á×ÔÏÒÕ ÄÒÕÇÉÈ
ÏÒÆÏÇÒÁÆÉÞÅÓËÉÈ ÓÌÏ×ÁÒÅÊ Ñ×ÌÑÅÔÓÑ ÔÏ, ÞÔÏ ÎÁÞÉÎÁÑ Ó ×ÅÒÓÉÉ 0.99c0 × ÎÅÇÏ
×ËÌÀÞÅÎÁ ÐÏÌÎÏÃÅÎÎÁÑ ÐÏÄÄÅÒÖËÁ ÂÕË×Ù £ (ÄÒÕÇÉÅ ÓÌÏ×ÁÒÉ ÐÒÏÓÔÏ ÚÁÍÅÎÑÀÔ
ÂÕË×Õ £ ÎÁ ÂÕË×Õ Å).  üÔÏ ÍÏÖÅÔ ÂÙÔØ ÏÞÅÎØ ÐÏÌÅÚÎÏ ÐÒÉ ÐÏÄÇÏÔÏ×ËÅ ÌÉÔÅÒÁÔÕÒÙ
ÄÌÑ ÄÅÔÅÊ ÍÌÁÄÛÅÇÏ ×ÏÚÒÁÓÔÁ, ÉÚÄÁÎÉÊ ÄÌÑ ÉÎÏÓÔÒÁÎÃÅ×, ÏÒÆÏÇÒÁÆÉÞÅÓËÉÈ
ÓÐÒÁ×ÏÞÎÉËÏ× -- ÔÁÍ, ÇÄÅ ÐÒÁ×ÉÌÁ ÉÚÄÁÎÉÑ ÔÒÅÂÕÀÔ ÉÓÐÏÌØÚÏ×ÁÎÉÑ ÂÕË×Ù £.

óÌÏ×ÁÒØ base.koi, Á ÔÁËÖÅ ÛÅÓÔØ ÄÏÐÏÌÎÉÔÅÌØÎÙÈ ÓÌÏ×ÁÒÅÊ (abbrev.koi,
computer.koi, for_name.koi, geography.koi, rare.koi, science.koi) É ÆÁÊÌ
russian.aff.koi ÐÏÓÔÁ×ÌÑÀÔÓÑ × ËÏÄÉÒÏ×ËÅ koi8-r.  äÌÑ ÐÒÅÏÂÒÁÚÏ×ÁÎÉÑ
ÔÅËÓÔÏ× × ÄÒÕÇÉÅ ÐÏÄÄÅÒÖÉ×ÁÅÍÙÅ ËÏÄÉÒÏ×ËÉ -- cp866 (alt), iso-8859-5,
cp1251 (win) É maccyrillic -- × ËÏÍÐÌÅËÔ ×ËÌÀÞÅÎ ÓËÒÉÐÔ-ÐÅÒÅËÏÄÉÒÏ×ÝÉË
trans, ÎÁÐÉÓÁÎÎÙÊ ÷ÌÁÄÉÍÉÒÏÍ ÷ÏÌÏ×ÉÞÅÍ.

÷ÎÉÍÁÎÉÅ!  ÷ ÓÌÏ×ÁÒØ rare.koi ×ÙÄÅÌÅÎÙ ÎÅËÏÔÏÒÙÅ ÒÅÄËÉÅ ÓÌÏ×Á, ÎÁÐÉÓÁÎÉÅ
ËÏÔÏÒÙÈ ÍÁÌÏ ÏÔÌÉÞÁÅÔÓÑ ÏÔ ÛÉÒÏËÏ ÒÁÓÐÒÏÓÔÒÁÎÅÎÎÙÈ ÓÌÏ× (ÎÁÐÒÉÍÅÒ, ÐÁÒÁ
ÓÌÏ× ÛÏÓÓÅ--ÛÁÓÓÅ) É ×ËÌÀÞÅÎÉÅ ËÏÔÏÒÙÈ × ÏÓÎÏ×ÎÏÊ ÓÌÏ×ÁÒØ ÍÏÖÅÔ ÐÒÉ×ÏÄÉÔØ
Ë ÐÒÏÐÕÓËÕ ÏÛÉÂÏË.  ðÏ ÕÍÏÌÞÁÎÉÀ ÜÔÉ ÓÌÏ×Á ÎÅ ×ËÌÀÞÁÀÔÓÑ × ÓÌÏ×ÁÒØ.  åÓÌÉ
ÜÔÉ ÓÌÏ×Á ×ÁÍ ÄÅÊÓÔ×ÉÔÅÌØÎÏ ÍÏÇÕÔ ÐÏÎÁÄÏÂÉÔØÓÑ (ÎÁÐÒÉÍÅÒ, ÐÒÉ ÓÏÚÄÁÎÉÉ
ÐÏÉÓËÏ×ÏÊ ÓÉÓÔÅÍÙ), ÕÂÅÒÉÔÅ ÚÎÁÞÏË # × ËÏÎÃÅ ÓÔÒÏËÉ dict = ... ×
Makefile.

óÌÏ×ÁÒØ ÐÏÓÔÏÑÎÎÏ ÓÏ×ÅÒÛÅÎÓÔ×ÕÅÔÓÑ, ÄÏÐÏÌÎÑÅÔÓÑ É ËÏÒÒÅËÔÉÒÕÅÔÓÑ.
ðÏÓÌÅÄÎÀÀ ×ÅÒÓÉÀ ÓÌÏ×ÁÒÑ ÍÏÖÎÏ ÎÁÊÔÉ ÎÁ ÓÅÒ×ÅÒÅ:

    ftp://scon155.phys.msu.su/pub/russian/ispell/rus-ispell.tar.gz

æÁÊÌÙ-ÚÁÇÏÔÏ×ËÉ ÄÌÑ ÐÏÌØÚÏ×ÁÔÅÌÅÊ Windows É DOS × ËÏÄÉÒÏ×ËÁÈ cp866 É cp1251
ÍÏÖÎÏ ÎÁÊÔÉ ÎÁ ÓÅÒ×ÅÒÅ:

    ftp://scon155.phys.msu.su/pub/russian/ispell/msdos/ricp866.zip
    ftp://scon155.phys.msu.su/pub/russian/ispell/msdos/ricp1251.zip

îÁ ÏÓÎÏ×Å ÜÔÏÇÏ ÓÌÏ×ÁÒÑ óÅÒÇÅÊ ÷ÉÎÉÃËÉÊ ÓÏÚÄÁÌ ÓÌÏ×ÁÒØ ÄÌÑ ÐÒÏ×ÅÒËÉ
ÐÒÁ×ÏÐÉÓÁÎÉÑ × ÔÅËÓÔÁÈ, ÎÁÂÒÁÎÎÙÈ × ÄÏÒÅÆÏÒÍÅÎÎÏÊ ÒÕÓÓËÏÊ ÏÒÆÏÇÒÁÆÉÉ.
ðÒÅÄÌÏÖÅÎÎÏÅ ÉÍ ÒÁÓÛÉÒÅÎÉÅ ËÏÄÉÒÏ×ËÉ koi8 É ÓÁÍÉ ÓÌÏ×ÁÒÉ ÍÏÖÎÏ ÎÁÊÔÉ ÐÏ
ÁÄÒÅÓÕ:

    http://oldrus-ispell.sourceforge.net/koi8-extended.html

÷ÁÒÉÁÎÔ ÓÌÏ×ÁÒÑ, ÐÏÄÇÏÔÏ×ÌÅÎÎÙÊ ÄÌÑ ÒÁÂÏÔÙ Ó ÐÒÏÇÒÁÍÍÏÊ MySpell, ÍÏÖÎÏ
ÎÁÊÔÉ ÐÏ ÁÄÒÅÓÕ:

    ftp://scon155.phys.msu.su/pub/russian/ispell/myspell/rus-myspell.tar.gz


õóôáîï÷ëá:

  A. äÌÑ ÐÏÌØÚÏ×ÁÔÅÌÅÊ, ÒÁÂÏÔÁÀÝÉÈ × UNIX

äÌÑ ÐÏÌØÚÏ×ÁÔÅÌÅÊ UNIX ÄÌÑ ÒÁÂÏÔÙ Ó ÏÒÆÏÇÒÁÆÉÞÅÓËÉÍ ÓÌÏ×ÁÒÅÍ ÒÕÓÓËÏÇÏ
ÑÚÙËÁ ÐÏÎÁÄÏÂÉÔÓÑ ÐÁËÅÔ ÐÒÏÇÒÁÍÍ ispell (ÐÏÓÌÅÄÎÑÑ ×ÅÒÓÉÑ ÉÍÅÅÔ ÎÏÍÅÒ
3.3.02).  üÔÉ ÐÒÏÇÒÁÍÍÙ ÏÂÙÞÎÏ ×ËÌÀÞÁÀÔÓÑ × ÄÉÓÔÒÉÂÕÔÉ×Ù UNIX É ÓËÏÒÅÅ
×ÓÅÇÏ ÕÖÅ ÉÍÅÀÔÓÑ ÎÁ ×ÁÛÅÍ ËÏÍÐØÀÔÅÒÅ.  ðÒÉ ÖÅÌÁÎÉÉ ÐÁËÅÔ ÍÏÖÎÏ ×ÚÑÔØ
ÐÏ ÁÄÒÅÓÕ
    http://fmg-www.cs.ucla.edu/geoff/ispell.html
ÉÌÉ ÎÁÊÔÉ ÎÁ ÌÀÂÏÍ ËÒÕÐÎÏÍ ftp-ÓÅÒ×ÅÒÅ.  ðÒÉ ÓÁÍÏÓÔÏÑÔÅÌØÎÏÊ ËÏÍÐÉÌÑÃÉÉ
ispell ÎÁÄÏ ÓËÏÐÉÒÏ×ÁÔØ ÆÁÊÌ local.h.samp × local.h, ÚÁËÏÍÍÅÎÔÉÒÏ×ÁÔØ ×
ÎÅÍ NO8BIT (#undef NO8BIT) É ÕÓÔÁÎÏ×ÉÔØ ÐÒÁ×ÉÌØÎÙÅ ÐÕÔÉ ÄÌÑ BINDIR,
LIBDIR É ÄÒÕÇÉÈ ÒÁÂÏÞÉÈ ÄÉÒÅËÔÏÒÉÊ.

þÔÏÂÙ ÐÏÓÔÒÏÉÔØ ÒÁÂÏÞÉÅ ÆÁÊÌÙ ÄÌÑ ispell, ×ÁÍ ÎÅÏÂÈÏÄÉÍ GNU make É
ÐÒÏÇÒÁÍÍÙ buildhash (ÏÄÎÁ ÉÚ ÐÒÏÇÒÁÍÍ, ÐÏÓÔÁ×ÌÑÅÍÙÈ ×ÍÅÓÔÅ Ó ispell),
sed, Á ÔÁËÖÅ sort, tr É uniq (ÓÔÁÎÄÁÒÔÎÙÅ ÔÅËÓÔÏ×ÙÅ ÕÔÉÌÉÔÙ UNIX), ÐÕÔÉ
Ë ËÏÔÏÒÙÍ ÕËÁÚÁÎÙ × ÐÅÒÅÍÅÎÎÏÊ $PATH.

  1) ðÏÍÅÓÔÉÔÅ ÆÁÊÌ rus-ispell.tar.gz × ÒÁÂÏÞÅÊ ÄÉÒÅËÔÏÒÉÉ É
     ÒÁÚÁÒÈÉ×ÉÒÕÊÔÅ ÅÇÏ Ó ÐÏÍÏÝØÀ ÏÄÎÏÊ ÉÚ ËÏÍÁÎÄ:
	gzip -dc rus-ispell.tar.gz | tar -xvf -
	tar -xzvf rus-ispell.tar.gz
  2) ïÔÒÅÄÁËÔÉÒÕÊÔÅ Makefile É ÕÂÅÄÉÔÅÓØ, ÞÔÏ LIB ÕËÁÚÙ×ÁÅÔ ÎÁ ÍÅÓÔÏ,
	ÇÄÅ ispell ÂÕÄÅÔ ÉÓËÁÔØ Ó×ÏÉ ÒÁÂÏÞÉÅ ÆÁÊÌÙ
  3) óÄÅÌÁÊÔÅ make ÄÌÑ ËÏÄÉÒÏ×ËÉ, ÉÓÐÏÌØÚÕÅÍÏÊ × ×ÁÛÅÊ ÓÉÓÔÅÍÅ:
     koi8-r (koi), iso-8859-5 (iso), cp866 (alt), cp1251 (win) ÉÌÉ
     maccyrillic (mac).  äÌÑ ÜÔÏÇÏ ×ÙÂÅÒÉÔÅ ÏÄÉÎ ÉÚ ÓÌÅÄÕÀÝÉÈ ×ÁÒÉÁÎÔÏ×:
	make koi (ÉÌÉ ÐÒÏÓÔÏ make)
	make iso
	make alt
	make win
	make mac
     óÏÚÄÁ×ÁÅÍÙÊ ÐÒÉ ÜÔÏÍ hash-ÆÁÊÌ ÎÅ ÂÕÄÅÔ ÐÏÄÄÅÒÖÉ×ÁÔØ ÂÕË×Õ £ (ËÁË
     ÔÒÅÂÕÅÔ ÔÏÇÏ ÐÒÁËÔÉËÁ ÂÏÌØÛÉÎÓÔ×Á ÉÚÄÁÎÉÊ ÎÁ ÒÕÓÓËÏÍ ÑÚÙËÅ).  åÓÌÉ
     ÖÅ ÐÏ ËÁËÏÊ-ÔÏ ÐÒÉÞÉÎÅ ×ÁÍ ÎÕÖÎÁ ÐÏÄÄÅÒÖËÁ ÂÕË×Ù £ (ÓÍ. ×ÙÛÅ), ÄÌÑ
     ×ËÌÀÞÅÎÉÑ ÐÏÄÄÅÒÖËÉ ÂÕË×Ù £ ÎÅÏÂÈÏÄÉÍÏ ÎÁÂÒÁÔØ:
	make koi YO=1 (ÉÌÉ ÐÒÏÓÔÏ make YO=1)
	make iso YO=1
	make alt YO=1
	make win YO=1
	make mac YO=1
  4) õÓÔÁÎÏ×ÉÔÅ ÓÌÏ×ÁÒÉ × ÒÁÂÏÞÅÊ ÄÉÒÅËÔÏÒÉÉ ispell (ÚÄÅÓØ ×ÁÍ ÍÏÇÕÔ
     ÐÏÎÁÄÏÂÉÔØÓÑ ÐÒÁ×Á ÄÏÓÔÕÐÁ root):
	make install
  5) ôÅÐÅÒØ ÍÏÖÎÏ ÓÔÅÒÅÔØ ÎÅÎÕÖÎÙÅ ÆÁÊÌÙ:
	make clean

  B. äÌÑ ÐÏÌØÚÏ×ÁÔÅÌÅÊ, ÒÁÂÏÔÁÀÝÉÈ × Windows

ðÏÌØÚÏ×ÁÔÅÌÉ, ÒÁÂÏÔÁÀÝÉÅ × Windows, ÍÏÇÕÔ ÉÓÐÏÌØÚÏ×ÁÔØ ÐÒÏ×ÅÒËÕ ÒÕÓÓËÏÊ
ÏÒÆÏÇÒÁÆÉÉ ÓÏ ÓÌÏ×ÁÒÑÍÉ ispell, ÒÁÂÏÔÁÑ × ÐÒÏÇÒÁÍÍÅ TxtEdit (Á×ÔÏÒ --
ìÕÚÉÕÓ ûÎÁÊÄÅÒ).  óÁÍÕ ÐÒÏÇÒÁÍÍÕ ÍÏÖÎÏ ÎÁÊÔÉ ÐÏ ÁÄÒÅÓÕ
    http://www.luziusschneider.com/TxtEditHome.htm
É ÄÏÐÏÌÎÉÔØ ÅÅ ÐÒÏÇÒÁÍÍÏÊ ispell, ÁÄÁÐÔÉÒÏ×ÁÎÎÏÊ ÄÌÑ win32, ËÏÔÏÒÕÀ ÍÏÖÎÏ
×ÚÑÔØ Ó ÔÏÇÏ ÖÅ ÓÁÊÔÁ ÐÏ ÁÄÒÅÓÕ:
    http://www.luziusschneider.com/Speller/ISpCzLoRu.exe
õÓÔÁÎÏ×ËÁ ÜÔÉÈ ÐÒÏÇÒÁÍÍ ÎÅ ×ÙÚÙ×ÁÅÔ ÐÒÏÂÌÅÍ.

îÅÄÏÓÔÁÔËÏÍ ÐÒÏÇÒÁÍÍÙ Ñ×ÌÑÅÔÓÑ ÉÓÐÏÌØÚÏ×ÁÎÉÅ ÕÓÔÁÒÅ×ÛÅÊ (ÐÒÉÍÅÒÎÏ ÐÑÔÉÌÅÔÎÅÊ
ÄÁ×ÎÏÓÔÉ) ×ÅÒÓÉÉ ÎÁÓÔÏÑÝÅÇÏ ÓÌÏ×ÁÒÑ.  äÌÑ ÏÂÎÏ×ÌÅÎÉÑ ÜÔÏÊ ×ÅÒÓÉÉ ÐÏÌØÚÏ×ÁÔÅÌÉ
Windows ÍÏÇÕÔ ×ÚÑÔØ ÇÏÔÏ×ÙÅ affix-ÆÁÊÌ É ÓÐÉÓËÉ ÓÌÏ× × ËÏÄÉÒÏ×ËÅ cp1251 ×
×ÁÒÉÁÎÔÁÈ Ó ÐÏÄÄÅÒÖËÏÊ É ÂÅÚ ÐÏÄÄÅÒÖËÉ ÂÕË×Ù £, ËÏÔÏÒÙÅ ÍÏÖÎÏ ÎÁÊÔÉ ÐÏ ÁÄÒÅÓÕ:

    ftp:://scon155.phys.msu.su/pub/russian/ispell/msdos/ricp866.zip
    ftp://scon155.phys.msu.su/pub/russian/ispell/msdos/ricp1251.zip

äÌÑ ÏÂÎÏ×ÌÅÎÉÑ ÓÌÏ×ÁÒÅÊ ÎÅÏÂÈÏÄÉÍÏ ÐÒÏÓÔÏ ÒÁÓÐÁËÏ×ÁÔØ ÐÏÌÕÞÅÎÎÙÅ ÆÁÊÌÙ ×
ÄÉÒÅËÔÏÒÉÉ Program Files\Common Files\ISpell, ÚÁÐÕÓÔÉÔØ ÐÒÏÇÒÁÍÍÕ buildhash
(buildhash.exe russian.dic russian.aff russian.hash), Á ÚÁÔÅÍ ÐÅÒÅÍÅÓÔÉÔØ
ÆÁÊÌÙ russian.aff, russianyo.aff, russian.hash É russianyo.hash ×
ÐÏÄÄÉÒÅËÔÏÒÉÀ Russian, ÇÄÅ ispell ÈÒÁÎÉÔ ÒÁÂÏÞÉÅ ÆÁÊÌÙ.


éóðïìøúï÷áîéå:

	ispell -d russian ÉÍÑ_ÆÁÊÌÁ

----------------------------------------------------------------
  óÏ ×ÓÅÍÉ ÚÁÍÅÞÁÎÉÑÍÉ, ÐÏÖÅÌÁÎÉÑÍÉ ÐÒÏÛÕ ÏÂÒÁÝÁÔØÓÑ Ë Á×ÔÏÒÕ,
  áÌÅËÓÁÎÄÒÕ ìÅÂÅÄÅ×Õ (swan@scon155.phys.msu.su)

==============================================================================
Dutch (nl-NL-3-0.bdic) - BSD-3-Clause OR CC-BY-3.0
==============================================================================

Source
======
https://addons.mozilla.org/firefox/downloads/latest/3291/addon-3291-latest.xpi

Table of contents
=================
README_nl_NL.txt

README_nl_NL.txt
================
                                [ENGLISH]
        You are kindly requested to read this file "license_en_EN.txt"
     and to keep a copy of it with every copy you make of this language file.

1. Name: Dutch word list for spell checking - OpenTaal
2. Version of words list: 2.10G; version of spell checking: 2.10G.
3. Requirements: Hunspell 1.2.8 and higher
4. Spelling Seal of Dutch Language Union: The OpenTaal list of lemmas has
   received the Spelling Seal of Approval from the Dutch Language Union, the
   formal Dutch language institute. For more information please see:
   http://www.taalunieversum.org/keurmerk/
5. Copyrights: © 2006-2010 OpenTaal, © 2001-2005 Simon Brouwer e.a.,
   © 1996 Nederlandstalige Tex Gebruikersgroep
6. Licenses: OpenTaal aims to create and publish free Dutch language files. To
   enable the broadest (re)use the language files are freely available under the
   below, liberal licenses at the discretion of the user. We strongly recommend
   to read the applicable license before usage.
   A. BSD (revised version):
   - Full license text: http://creativecommons.org/licenses/BSD/legalcode
   - Summary: http://creativecommons.org/licenses/BSD/deed.en
   B. Creative Commons, Attribution 3.0 (unported)
   - Full license text: http://creativecommons.org/licenses/by/3.0/legalcode
   - Summary: http://creativecommons.org/licenses/by/3.0/deed.en
7. Support OpenTaal: OpenTaal is a non-profit volunteer project. With your
   (small) financial support OpenTaal will further expand its activities and
   enhance its professionalism. Your donation is welcome at
   account number: 15.62.32.782, BIC: RABONL2U, IBAN: NL88RABO0156232782 of
   Stichting OpenTaal / OpenTaal Foundation. In the Netherlands your donations
   are tax deductible. OpenTaal Foundation has been designated by the Dutch Tax
   Administration as an Institution for General Benefit (algemeen nut beogende
   instelling or ANBI). Please see: http://belastingdienst.nl/anbi/
8. Participate: Everyone is welcome to participate. Please give feedback,
   discuss on the mailing list or run Harvester. By contributing to the project
   you agree that your contribution is available under free or/open source
   licenses. In case you wish, your name will be mentioned on the website. Your
   are invited to send us your written request.
9. Rights of third parties: OpenTaal respects the rights of third parties and
   aims to keep its data freely available. Therefore you may no use protected
   sources of third parties, i.e. dictionaries, without their permission when
   you contribute to the project. It is permitted to use the materials of the
   Dutch Language Union, i.e. their spelling instruction and word list. In case
   you believe OpenTaal is violating your rights, we ask you to send us a
   written notice as soon as possible.
10.Contact: OpenTaal Foundation, http://www.opentaal.org, bestuur@opentaal.org

________________________________________________________________
                              [NEDERLANDS]
        U wordt vriendelijk verzocht om dit bestand ("licentie_nl_NL.txt")
      te lezen en mee te leveren bij iedere kopie van dit taalhulpbestand.

1. Naam: Nederlandstalige woordenlijst voor spellingcontrole - OpenTaal
2. Versie woordenlijst: 2.10G; versie spellingcontrole: 2.10G
3. Vereisten: Hunspell 1.2.8 en hoger
4. Keurmerk Spelling Nederlandse Taalunie: De lijst met basiswoorden van
   OpenTaal draagt het keurmerk van de Nederlandse Taalunie. Voor meer
   informatie zie: http://www.taalunieversum.org/keurmerk
5. Auteursrechten: © 2006-2010 OpenTaal, © 2001-2005 Simon Brouwer e.a.,
   © 1996 Nederlandstalige Tex Gebruikersgroep
6. Licenties: OpenTaal heeft als doel om vrij beschikbare Nederlandstalige
   taalhulpbestanden te ontwikkelen en te verspreiden. Om breed (her)gebruik
   mogelijk te maken zijn de taalhulpbestanden gratis beschikbaar onder de twee
   onderstaande, liberale licenties naar keuze van de gebruiker. U wordt ten
   zeerste aangeraden om voorafgaand aan het gebruik kennis te nemen van de
   toepasselijke licentie.
   A. BSD (herziene versie):
   - Volledige licentie: http://creativecommons.org/licenses/BSD/legalcode
   - Samenvatting: http://creativecommons.org/licenses/BSD/deed.nl
   B. Creative Commons, Naamsvermelding 3.0 (unported)
   - Volledige licentie: http://creativecommons.org/licenses/by/3.0/legalcode
   - Samenvatting: http://creativecommons.org/licenses/by/3.0/deed.nl
7. Steun OpenTaal: OpenTaal is een vrijwilligersproject zonder winstoogmerk.
   Door uw (kleine) financiële steun kan OpenTaal meer activiteiten ontplooien
   en het project professionaliseren. Uw donatie is van harte welkom op
   rekeningnummer 15.62.32.782 t.n.v. Stichting OpenTaal. Uw giften zijn
   aftrekbaar van de belasting. Stichting OpenTaal is namelijk door de
   Belastingdienst erkend als ANBI, oftewel "Algemeen Nut Beogende Instelling".
   Zie: http://belastingdienst.nl/anbi/
8. Meedoen: Iedereen is welkom om mee te doen. Meld fouten, discussieer mee op
   de mailinglijst of draai Harvester. Door bij te dragen aan het project stemt
   u ermee in dat uw bijdrage aan het desbetreffende taalhulpbestand beschikbaar
   komt onder vrije en/of opensource licenties. Indien u dat wenst, dan kan uw
   naam op de website genoemd worden. We ontvangen uw schriftelijk verzoek
   daarvoor graag.
9. Rechten van derden: OpenTaal respecteert de rechten van derden en
   wil haar gegevens vrij beschikbaar houden. Voor bijdragen aan het project mag
   u daarom niet zonder toestemming gebruikmaken van beschermde naslagwerken,
   zoals woordenboeken. Wel is het toegestaan om gebruik te maken van de
   materialen van de Nederlandse Taalunie, zoals de leidraad en de woordenlijst.
   Indien u van mening bent dat OpenTaal inbreuk maakt op uw rechten, dan
   verzoeken we u hierover zo spoedig mogelijk schriftelijk contact met ons op
   te nemen.
10.Contact: Stichting OpenTaal, http://www.opentaal.org, bestuur@opentaal.org

==============================================================================
Swedish (sv-SE-3-0.bdic) - LGPL-3.0-only
==============================================================================

Source
======
https://dsso.googlecode.com/files/sv-2.12.zip

Table of contents
=================
README.txt

README.txt
==========
This Swedish Dictionary for Spell Checking is maintained by
Göran Andersson <goran@init.se>.

Copyright © 2003-2012 Göran Andersson <goran@init.se>.

This dictionary is made available subject to the terms of GNU Lesser General Public License Version 3. A copy of the LGPL license can be found at http://www.gnu.org/licenses/lgpl-3.0.html .

==============================================================================
Persian (fa-IR-9-0.bdic) - Apache-2.0
==============================================================================

Source
======
https://github.com/b00f/lilak

License
=======
Lilak, Persian Spell Checking Dictionary

Copyright 2015 Mostafa Sedaghat Joo

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.

README
======
Lilak is an open source project for generating Persian dictionary for hunspell
 spell checker based on Persian Morphology.
This dictionary is free and the source is available under Apache License
 Version 2.0.

==============================================================================
Romanian (ro-RO-3-0.bdic) - GPL-2.0-or-later OR LGPL-2.1-or-later OR MPL-1.1
==============================================================================

The Romanian dictionary is taken from the rospell project:

--------------------------------------------------------------------------------

Packaging:
  Lucian Constantin (rospell) <struct_bylighting at yahoo dot com>

Original Word List By:
  Lucian Constantin (rospell) <struct_bylighting at yahoo dot com>
  Sorin Sbarnea (http://www.i18n.ro)
  Alexandru Szasz (Mozilla and OpenOffice.org Romanian Translation Team)
  Ionut Paduraru (http://www.archeus.ro)
  Adrian Stoica (OpenOffice.org Romanian Translation Team) <adrian dot stoica at cuvinte dot ro>
  Nicu Buculei (OpenOffice.org Romanian Translation Team) <nicu at apsro dot com>
  Catalin Francu (http://dexonline.ro)
  Ionel Mugurel Ciobica (previous aspell releases) <tgakic at sg10 chem tue nl>
  Mihai Budiu (ispell dictionary) <mihaib at cs cmu edu>

Copyright Terms:

 GPL 2.0/LGPL 2.1/MPL 1.1 tri-license

 The contents of this software may be used under the terms of
 the GNU General Public License Version 2 or later (see COPYING.GPL), or
 the GNU Lesser General Public License Version 2.1 or later (the "LGPL",
 see COPYING.LGPL) or (excepting the LGPLed GNU gettext library in the
 intl/ directory) the Mozilla Public License Version 1.1 or later
 (the "MPL", see COPYING.MPL).

 Software distributed under these licenses is distributed on an "AS IS" basis,
 WITHOUT WARRANTY OF ANY KIND, either express or implied. See the licences
 for the specific language governing rights and limitations under the licenses.


Support:

  Please direct all your questions on http://groups.google.com/group/rospell mailing
  list, or contact the packager directly.

==============================================================================
German (de-DE-3-0.bdic) - GPL-2.0-only OR GPL-3.0-only
==============================================================================

igerman98 - dictionaries for German language
Copyright (C) 1999-2016 Björn Jacke <bjoern@j3e.de>.

    This program is free software; you can redistribute it and/or modify
    it under the terms of the GNU General Public License version 2 or 3 as
    published by the Free Software Foundation.

    This program is distributed in the hope that it will be useful,
    but WITHOUT ANY WARRANTY; without even the implied warranty of
    MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
    GNU General Public License for more details.

    You should have received a copy of the GNU General Public License
    along with this program; if not, write to the Free Software
    Foundation, Inc., 59 Temple Place, Suite 330, Boston, MA  02111-1307  USA

==============================================================================
Spanish (es-ES-3-0.bdic) - GPL-3.0-or-later OR LGPL-3.0-or-later OR MPL-1.1-or-later
==============================================================================

****************************************************************************
  **                                                                        **
  **          Diccionario para corrección ortográfica en español de         **
  **                      LibreOffice/Apache OpenOffice                     **
  **                                                                        **
  ****************************************************************************

Para: es_ES

  ****************************************************************************

                                  Versión 2.8

SUMARIO

1. AUTOR
2. LICENCIA
3. COLABORACIÓN
4. AGRADECIMIENTOS


1. AUTOR

   Este diccionario ha sido desarrollado inicialmente por Santiago Bosio;
quien actualmente coordina el desarrollo de todos los diccionarios localizados.

   El diccionario es un desarrollo completamente nuevo, y NO ESTÁ BASADO en el
trabajo de Jesús Carretero y Santiago Rodríguez, ni en la versión adaptada al
formato de MySpell por Richard Holt.

2. LICENCIA

   Este diccionario para corrección ortográfica, integrado por el fichero
de afijos y la lista de palabras (es_ES[.aff|.dic]) se distribuye
bajo un triple esquema de licencias disjuntas: GNU GPL versión 3 o posterior,
GNU LGPL versión 3 o posterior, ó MPL versión 1.1 o posterior. Puede
seleccionar libremente bajo cuál de estas licencias utilizará este diccionario.
En el fichero LICENSE.md encontrá más detalles.

3. COLABORACIÓN

   Este diccionario es resultado del trabajo colaborativo de muchas personas.
La buena noticia es que ¡usted también puede participar!

   ¿Tiene dudas o sugerencias? ¿Desearía ver palabras agregadas, o que se
realizaran correcciones? Consulte las indicaciones técnicas publicadas en
CONTRIBUTING.md. Estaremos encantados de atenderle.

4. AGRADECIMIENTOS

   Hay varias personas que han colaborado con aportes o sugerencias a la
creación de este diccionario. Se agradece especialmente a:

   - Richard Holt.
   - Marcelo Garrone.
   - Kevin Hendricks.
   - Juan Rey Saura.
   - Carlos Dávila.
   - Román Gelbort.
   - J. Eduardo Moreno.
   - Gonzalo Higuera Díaz.
   - Ricardo Palomares Martínez.
   - Sergio Medina.
   - Ismael Olea.
   - Alejandro Moreno.
   - Alexandro Colorado.
   - Andrés Sánchez.
   - Juan Rafael Fernández García.
   - eksperimental.
   - Ezequiel (ezeperez26).
   - KNTRO.
   - Ricardo Berlasso.
   - Edward Villegas-Pulgarin (cosmocalibur)
   - y a todos los integrantes de la comunidad en español que proponen mejoras
     a este diccionario.

==============================================================================
Turkish (tr-TR-4-0.bdic) - MIT
==============================================================================

The MIT License (MIT)

Copyright (c) 2014 Harun Reşit Zafer

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

==============================================================================
Greek (el-GR-3-0.bdic) - MPL-1.1 OR GPL-2.0 OR LGPL-2.1
==============================================================================

name      :  el_GR 0.9 version of the greek dictionary
dd/mm/yyyy:  14/03/2015
License   :  MPL 1.1/GPL 2.0/LGPL 2.1
contact   :  Steve Stavropoulos
URL       :  http://elspell.math.upatras.gr

Added about 240259 new words in this release (courtesy of Γιώργος Γέγος, with the kind help of Nick Demou).

 Steve Stavropoulos

==================

name      : el_GR (v.003) Enhanced Version
dd/mm/yyyy: 08/02/2002
License   : GNU GPL
contact   : evris@source.gr
URL       : ispell.source.gr
-----------------------------------------------
This dictionary is based on greek wordlist and affixes used by ispell
(which based on older work of Mitalas and Seraskeris). Many thanks to
Voula Sanida (voulariba@source.gr) and Panayotis Vryonis (vrypan@yassou.net)
for their help in converting the affix rules and to all the people that
contributed words to the vocabulary.
Evripidis Papakostas (evris@source.gr)

==================

The new Licence:

Version: MPL 1.1/GPL 2.0/LGPL 2.1

The contents of this file are subject to the Mozilla Public License Version
1.1 (the "License"); you may not use this file except in compliance with
the License. You may obtain a copy of the License at
http://www.mozilla.org/MPL/

Software distributed under the License is distributed on an "AS IS" basis,
WITHOUT WARRANTY OF ANY KIND, either express or implied. See the License
for the specific language governing rights and limitations under the
License.

Alternatively, the contents of this file may be used under the terms of
either the GNU General Public License Version 2 or later (the "GPL"), or
the GNU Lesser General Public License Version 2.1 or later (the "LGPL"),
in which case the provisions of the GPL or the LGPL are applicable instead
of those above. If you wish to allow use of your version of this file only
under the terms of either the GPL or the LGPL, and not to allow others to
use your version of this file under the terms of the MPL, indicate your
decision by deleting the provisions above and replace them with the notice
and other provisions required by the GPL or the LGPL. If you do not delete
the provisions above, a recipient may use your version of this file under
the terms of any one of the MPL, the GPL or the LGPL.

==============================================================================
Hebrew (he-IL-3-0.bdic) - AGPL-3.0-only
==============================================================================

Hspell is copyright (C) 2000-2017, Nadav Har'El and Dan Kenigsberg.

It is released to the public under the GNU Affero General Public License
(AGPL) version 3. See the COPYING file included in this distribution for the
whole text of the license.

Note that not only the programs in the distribution, but also the
dictionary files and the generated word lists, are licensed under the AGPL.
There is no warranty of any kind for the contents of this distribution.

==============================================================================
Danish (da-DK-3-0.bdic) - GPL-2.0 OR LGPL-2.1 OR MPL-1.1
==============================================================================

Stavekontrolden - Danish dictionary files for Hunspell and thesaurus files for MyThes
Version 2.8.034 - 01-11-2023
da_DK.dic, da_DK.aff, th_da_DK.dat, th_da_DK.idx: © 2020 Foreningen for frit tilgængelige sprogværktøjer - http://www.stavekontrolden.dk
These files are published under the following open source licenses:

GNU GPL version 2.0 - https://www.gnu.org/licenses/gpl-2.0.html
GNU LGPL version 2.1 - https://www.gnu.org/licenses/lgpl-2.1.html
Mozilla MPL version 1.1 - https://www.mozilla.org/en-US/MPL/1.1/

This dictionary is based on data from Det Danske Sprog- og Litteraturselskab
(The Danish Society for Language and Literature), https://dsl.dk.
Thanks to Lyngby-Taarbæk Kommune, Gribskov Kommune and Region Midtjylland for financial support to the thesaurus project.

==============================================================================
Czech (cs-CZ-3-0.bdic) - GPL-2.0
==============================================================================

From the reviewed copyright file of the package:

Files: dictionaries/cs_CZ/*
Copyright: 2003 Pavel Janík <Pavel@Janik.cz>
License: GPL-2

==============================================================================
Indonesian (id-ID-3-0.bdic) - LGPL-3.0
==============================================================================

From the reviewed copyright file of the package:

Files: dictionaries/id/id_ID.*
Copyright: Copyright (C) 2017 Ali Ahmadi <idnux09@gmail.com>
License: LGPL-3

==============================================================================
Korean (ko-3-0.bdic) - GPL-3.0-or-later
==============================================================================

Format: https://www.debian.org/doc/packaging-manuals/copyright-format/1.0/
Upstream-Name: hunspell-dict-ko
Upstream-Contact: https://github.com/spellcheck-ko/
Source: https://github.com/spellcheck-ko/hunspell-dict-ko/releases

Files: *
Copyright: 2008-2019, spellcheck-ko contributors
License: MPL-1.1 or GPL-2+ or LGPL-2.1+
Comment:
 The contents of this file are subject to the Mozilla Public License Version 
 1.1 (the "License"); you may not use this file except in compliance with 
 the License. You may obtain a copy of the License at 
 http://www.mozilla.org/MPL/
 .
 Software distributed under the License is distributed on an "AS IS" basis,
 WITHOUT WARRANTY OF ANY KIND, either express or implied. See the License
 for the specific language governing rights and limitations under the
 License.
 .
 The Original Code is Hunspell Korean spellchecking dictionary.
 .
 The Initial Developer of the Original Code is
  Changwoo Ryu.
 .
 Portions created by the Initial Developer are Copyright (C) 2008, 2009
 the Initial Developer. All Rights Reserved.
 .
  Contributor(s):
  Changwoo Ryu <cwryu%debian.org>
  Namhyung Kim <namhyung%gmail.com>
 .
 Alternatively, the contents of this file may be used under the terms of
 either the GNU General Public License Version 2 or later (the "GPL"), or
 the GNU Lesser General Public License Version 2.1 or later (the "LGPL"),
 in which case the provisions of the GPL or the LGPL are applicable instead
 of those above. If you wish to allow use of your version of this file only
 under the terms of either the GPL or the LGPL, and not to allow others to
 use your version of this file under the terms of the MPL, indicate your
 decision by deleting the provisions above and replace them with the notice
 and other provisions required by the GPL or the LGPL. If you do not delete
 the provisions above, a recipient may use your version of this file under
 the terms of any one of the MPL, the GPL or the LGPL.
 .
 On Debian systems, the complete text of the GNU Lesser General Public
 License can be found in the file `/usr/share/common-licenses/GPL-2'.

Files: dict-ko-builtins.yaml data/entries/*.yaml
Copyright: 2008-2019, spellcheck-ko contributors
License: CC-BY-SA-4.0

Files: dict-ko-data.yaml
Copyright: 2008-2019, spellcheck-ko contributors
License: GPL-3+
 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.
 .
 This program is distributed in the hope that it will be useful,
 but WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 GNU General Public License for more details.
 .
 You should have received a copy of the GNU General Public License
 along with this program.  If not, see <http://www.gnu.org/licenses/>.
 .
 On Debian systems, the complete text of the GNU Lesser General Public
 License can be found in the file `/usr/share/common-licenses/GPL-2'.

Files: debian/*
Copyright: 2008-2019, Changwoo Ryu
License: MPL-1.1 or GPL-2+ or LGPL-2.1+

License: MPL-1.1
                           MOZILLA PUBLIC LICENSE
                                 Version 1.1
 .
                               ---------------
 .
 1. Definitions.
 .
      1.0.1. "Commercial Use" means distribution or otherwise making the
      Covered Code available to a third party.
 .
      1.1. "Contributor" means each entity that creates or contributes to
      the creation of Modifications.
 .
      1.2. "Contributor Version" means the combination of the Original
      Code, prior Modifications used by a Contributor, and the Modifications
      made by that particular Contributor.
 .
      1.3. "Covered Code" means the Original Code or Modifications or the
      combination of the Original Code and Modifications, in each case
      including portions thereof.
 .
      1.4. "Electronic Distribution Mechanism" means a mechanism generally
      accepted in the software development community for the electronic
      transfer of data.
 .
      1.5. "Executable" means Covered Code in any form other than Source
      Code.
 .
      1.6. "Initial Developer" means the individual or entity identified
      as the Initial Developer in the Source Code notice required by Exhibit
      A.
 .
      1.7. "Larger Work" means a work which combines Covered Code or
      portions thereof with code not governed by the terms of this License.
 .
      1.8. "License" means this document.
 .
      1.8.1. "Licensable" means having the right to grant, to the maximum
      extent possible, whether at the time of the initial grant or
      subsequently acquired, any and all of the rights conveyed herein.
 .
      1.9. "Modifications" means any addition to or deletion from the
      substance or structure of either the Original Code or any previous
      Modifications. When Covered Code is released as a series of files, a
      Modification is:
           A. Any addition to or deletion from the contents of a file
           containing Original Code or previous Modifications.
 .
           B. Any new file that contains any part of the Original Code or
           previous Modifications.
 .
      1.10. "Original Code" means Source Code of computer software code
      which is described in the Source Code notice required by Exhibit A as
      Original Code, and which, at the time of its release under this
      License is not already Covered Code governed by this License.
 .
      1.10.1. "Patent Claims" means any patent claim(s), now owned or
      hereafter acquired, including without limitation, method, process,
      and apparatus claims, in any patent Licensable by grantor.
 .
      1.11. "Source Code" means the preferred form of the Covered Code for
      making modifications to it, including all modules it contains, plus
      any associated interface definition files, scripts used to control
      compilation and installation of an Executable, or source code
      differential comparisons against either the Original Code or another
      well known, available Covered Code of the Contributor's choice. The
      Source Code can be in a compressed or archival form, provided the
      appropriate decompression or de-archiving software is widely available
      for no charge.
 .
      1.12. "You" (or "Your") means an individual or a legal entity
      exercising rights under, and complying with all of the terms of, this
      License or a future version of this License issued under Section 6.1.
      For legal entities, "You" includes any entity which controls, is
      controlled by, or is under common control with You. For purposes of
      this definition, "control" means (a) the power, direct or indirect,
      to cause the direction or management of such entity, whether by
      contract or otherwise, or (b) ownership of more than fifty percent
      (50%) of the outstanding shares or beneficial ownership of such
      entity.
 .
 2. Source Code License.
 .
      2.1. The Initial Developer Grant.
      The Initial Developer hereby grants You a world-wide, royalty-free,
      non-exclusive license, subject to third party intellectual property
      claims:
           (a) under intellectual property rights (other than patent or
           trademark) Licensable by Initial Developer to use, reproduce,
           modify, display, perform, sublicense and distribute the Original
           Code (or portions thereof) with or without Modifications, and/or
           as part of a Larger Work; and
 .
           (b) under Patents Claims infringed by the making, using or
           selling of Original Code, to make, have made, use, practice,
           sell, and offer for sale, and/or otherwise dispose of the
           Original Code (or portions thereof).
 .
           (c) the licenses granted in this Section 2.1(a) and (b) are
           effective on the date Initial Developer first distributes
           Original Code under the terms of this License.
 .
           (d) Notwithstanding Section 2.1(b) above, no patent license is
           granted: 1) for code that You delete from the Original Code; 2)
           separate from the Original Code; or 3) for infringements caused
           by: i) the modification of the Original Code or ii) the
           combination of the Original Code with other software or devices.
 .
      2.2. Contributor Grant.
      Subject to third party intellectual property claims, each Contributor
      hereby grants You a world-wide, royalty-free, non-exclusive license
 .
           (a) under intellectual property rights (other than patent or
           trademark) Licensable by Contributor, to use, reproduce, modify,
           display, perform, sublicense and distribute the Modifications
           created by such Contributor (or portions thereof) either on an
           unmodified basis, with other Modifications, as Covered Code
           and/or as part of a Larger Work; and
 .
           (b) under Patent Claims infringed by the making, using, or
           selling of Modifications made by that Contributor either alone
           and/or in combination with its Contributor Version (or portions
           of such combination), to make, use, sell, offer for sale, have
           made, and/or otherwise dispose of: 1) Modifications made by that
           Contributor (or portions thereof); and 2) the combination of
           Modifications made by that Contributor with its Contributor
           Version (or portions of such combination).
 .
           (c) the licenses granted in Sections 2.2(a) and 2.2(b) are
           effective on the date Contributor first makes Commercial Use of
           the Covered Code.
 .
           (d) Notwithstanding Section 2.2(b) above, no patent license is
           granted: 1) for any code that Contributor has deleted from the
           Contributor Version; 2) separate from the Contributor Version;
           3) for infringements caused by: i) third party modifications of
           Contributor Version or ii) the combination of Modifications made
           by that Contributor with other software (except as part of the
           Contributor Version) or other devices; or 4) under Patent Claims
           infringed by Covered Code in the absence of Modifications made by
           that Contributor.
 .
 3. Distribution Obligations.
 .
      3.1. Application of License.
      The Modifications which You create or to which You contribute are
      governed by the terms of this License, including without limitation
      Section 2.2. The Source Code version of Covered Code may be
      distributed only under the terms of this License or a future version
      of this License released under Section 6.1, and You must include a
      copy of this License with every copy of the Source Code You
      distribute. You may not offer or impose any terms on any Source Code
      version that alters or restricts the applicable version of this
      License or the recipients' rights hereunder. However, You may include
      an additional document offering the additional rights described in
      Section 3.5.
 .
      3.2. Availability of Source Code.
      Any Modification which You create or to which You contribute must be
      made available in Source Code form under the terms of this License
      either on the same media as an Executable version or via an accepted
      Electronic Distribution Mechanism to anyone to whom you made an
      Executable version available; and if made available via Electronic
      Distribution Mechanism, must remain available for at least twelve (12)
      months after the date it initially became available, or at least six
      (6) months after a subsequent version of that particular Modification
      has been made available to such recipients. You are responsible for
      ensuring that the Source Code version remains available even if the
      Electronic Distribution Mechanism is maintained by a third party.
 .
      3.3. Description of Modifications.
      You must cause all Covered Code to which You contribute to contain a
      file documenting the changes You made to create that Covered Code and
      the date of any change. You must include a prominent statement that
      the Modification is derived, directly or indirectly, from Original
      Code provided by the Initial Developer and including the name of the
      Initial Developer in (a) the Source Code, and (b) in any notice in an
      Executable version or related documentation in which You describe the
      origin or ownership of the Covered Code.
 .
      3.4. Intellectual Property Matters
           (a) Third Party Claims.
           If Contributor has knowledge that a license under a third party's
           intellectual property rights is required to exercise the rights
           granted by such Contributor under Sections 2.1 or 2.2,
           Contributor must include a text file with the Source Code
           distribution titled "LEGAL" which describes the claim and the
           party making the claim in sufficient detail that a recipient will
           know whom to contact. If Contributor obtains such knowledge after
           the Modification is made available as described in Section 3.2,
           Contributor shall promptly modify the LEGAL file in all copies
           Contributor makes available thereafter and shall take other steps
           (such as notifying appropriate mailing lists or newsgroups)
           reasonably calculated to inform those who received the Covered
           Code that new knowledge has been obtained.
 .
           (b) Contributor APIs.
           If Contributor's Modifications include an application programming
           interface and Contributor has knowledge of patent licenses which
           are reasonably necessary to implement that API, Contributor must
           also include this information in the LEGAL file.
 .
           (c) Representations.
           Contributor represents that, except as disclosed pursuant to
           Section 3.4(a) above, Contributor believes that Contributor's
           Modifications are Contributor's original creation(s) and/or
           Contributor has sufficient rights to grant the rights conveyed by
           this License.
 .
      3.5. Required Notices.
      You must duplicate the notice in Exhibit A in each file of the Source
      Code. If it is not possible to put such notice in a particular Source
      Code file due to its structure, then You must include such notice in a
      location (such as a relevant directory) where a user would be likely
      to look for such a notice. If You created one or more Modification(s)
      You may add your name as a Contributor to the notice described in
      Exhibit A. You must also duplicate this License in any documentation
      for the Source Code where You describe recipients' rights or ownership
      rights relating to Covered Code. You may choose to offer, and to
      charge a fee for, warranty, support, indemnity or liability
      obligations to one or more recipients of Covered Code. However, You
      may do so only on Your own behalf, and not on behalf of the Initial
      Developer or any Contributor. You must make it absolutely clear than
      any such warranty, support, indemnity or liability obligation is
      offered by You alone, and You hereby agree to indemnify the Initial
      Developer and every Contributor for any liability incurred by the
      Initial Developer or such Contributor as a result of warranty,
      support, indemnity or liability terms You offer.
 .
      3.6. Distribution of Executable Versions.
      You may distribute Covered Code in Executable form only if the
      requirements of Section 3.1-3.5 have been met for that Covered Code,
      and if You include a notice stating that the Source Code version of
      the Covered Code is available under the terms of this License,
      including a description of how and where You have fulfilled the
      obligations of Section 3.2. The notice must be conspicuously included
      in any notice in an Executable version, related documentation or
      collateral in which You describe recipients' rights relating to the
      Covered Code. You may distribute the Executable version of Covered
      Code or ownership rights under a license of Your choice, which may
      contain terms different from this License, provided that You are in
      compliance with the terms of this License and that the license for the
      Executable version does not attempt to limit or alter the recipient's
      rights in the Source Code version from the rights set forth in this
      License. If You distribute the Executable version under a different
      license You must make it absolutely clear that any terms which differ
      from this License are offered by You alone, not by the Initial
      Developer or any Contributor. You hereby agree to indemnify the
      Initial Developer and every Contributor for any liability incurred by
      the Initial Developer or such Contributor as a result of any such
      terms You offer.
 .
      3.7. Larger Works.
      You may create a Larger Work by combining Covered Code with other code
      not governed by the terms of this License and distribute the Larger
      Work as a single product. In such a case, You must make sure the
      requirements of this License are fulfilled for the Covered Code.
 .
 4. Inability to Comply Due to Statute or Regulation.
 .
      If it is impossible for You to comply with any of the terms of this
      License with respect to some or all of the Covered Code due to
      statute, judicial order, or regulation then You must: (a) comply with
      the terms of this License to the maximum extent possible; and (b)
      describe the limitations and the code they affect. Such description
      must be included in the LEGAL file described in Section 3.4 and must
      be included with all distributions of the Source Code. Except to the
      extent prohibited by statute or regulation, such description must be
      sufficiently detailed for a recipient of ordinary skill to be able to
      understand it.
 .
 5. Application of this License.
 .
      This License applies to code to which the Initial Developer has
      attached the notice in Exhibit A and to related Covered Code.
 .
 6. Versions of the License.
 .
      6.1. New Versions.
      Netscape Communications Corporation ("Netscape") may publish revised
      and/or new versions of the License from time to time. Each version
      will be given a distinguishing version number.
 .
      6.2. Effect of New Versions.
      Once Covered Code has been published under a particular version of the
      License, You may always continue to use it under the terms of that
      version. You may also choose to use such Covered Code under the terms
      of any subsequent version of the License published by Netscape. No one
      other than Netscape has the right to modify the terms applicable to
      Covered Code created under this License.
 .
      6.3. Derivative Works.
      If You create or use a modified version of this License (which you may
      only do in order to apply it to code which is not already Covered Code
      governed by this License), You must (a) rename Your license so that
      the phrases "Mozilla", "MOZILLAPL", "MOZPL", "Netscape",
      "MPL", "NPL" or any confusingly similar phrase do not appear in your
      license (except to note that your license differs from this License)
      and (b) otherwise make it clear that Your version of the license
      contains terms which differ from the Mozilla Public License and
      Netscape Public License. (Filling in the name of the Initial
      Developer, Original Code or Contributor in the notice described in
      Exhibit A shall not of themselves be deemed to be modifications of
      this License.)
 .
 7. DISCLAIMER OF WARRANTY.
 .
      COVERED CODE IS PROVIDED UNDER THIS LICENSE ON AN "AS IS" BASIS,
      WITHOUT WARRANTY OF ANY KIND, EITHER EXPRESSED OR IMPLIED, INCLUDING,
      WITHOUT LIMITATION, WARRANTIES THAT THE COVERED CODE IS FREE OF
      DEFECTS, MERCHANTABLE, FIT FOR A PARTICULAR PURPOSE OR NON-INFRINGING.
      THE ENTIRE RISK AS TO THE QUALITY AND PERFORMANCE OF THE COVERED CODE
      IS WITH YOU. SHOULD ANY COVERED CODE PROVE DEFECTIVE IN ANY RESPECT,
      YOU (NOT THE INITIAL DEVELOPER OR ANY OTHER CONTRIBUTOR) ASSUME THE
      COST OF ANY NECESSARY SERVICING, REPAIR OR CORRECTION. THIS DISCLAIMER
      OF WARRANTY CONSTITUTES AN ESSENTIAL PART OF THIS LICENSE. NO USE OF
      ANY COVERED CODE IS AUTHORIZED HEREUNDER EXCEPT UNDER THIS DISCLAIMER.
 .
 8. TERMINATION.
 .
      8.1. This License and the rights granted hereunder will terminate
      automatically if You fail to comply with terms herein and fail to cure
      such breach within 30 days of becoming aware of the breach. All
      sublicenses to the Covered Code which are properly granted shall
      survive any termination of this License. Provisions which, by their
      nature, must remain in effect beyond the termination of this License
      shall survive.
 .
      8.2. If You initiate litigation by asserting a patent infringement
      claim (excluding declatory judgment actions) against Initial Developer
      or a Contributor (the Initial Developer or Contributor against whom
      You file such action is referred to as "Participant") alleging that:
 .
      (a) such Participant's Contributor Version directly or indirectly
      infringes any patent, then any and all rights granted by such
      Participant to You under Sections 2.1 and/or 2.2 of this License
      shall, upon 60 days notice from Participant terminate prospectively,
      unless if within 60 days after receipt of notice You either: (i)
      agree in writing to pay Participant a mutually agreeable reasonable
      royalty for Your past and future use of Modifications made by such
      Participant, or (ii) withdraw Your litigation claim with respect to
      the Contributor Version against such Participant. If within 60 days
      of notice, a reasonable royalty and payment arrangement are not
      mutually agreed upon in writing by the parties or the litigation claim
      is not withdrawn, the rights granted by Participant to You under
      Sections 2.1 and/or 2.2 automatically terminate at the expiration of
      the 60 day notice period specified above.
 .
      (b) any software, hardware, or device, other than such Participant's
      Contributor Version, directly or indirectly infringes any patent, then
      any rights granted to You by such Participant under Sections 2.1(b)
      and 2.2(b) are revoked effective as of the date You first made, used,
      sold, distributed, or had made, Modifications made by that
      Participant.
 .
      8.3. If You assert a patent infringement claim against Participant
      alleging that such Participant's Contributor Version directly or
      indirectly infringes any patent where such claim is resolved (such as
      by license or settlement) prior to the initiation of patent
      infringement litigation, then the reasonable value of the licenses
      granted by such Participant under Sections 2.1 or 2.2 shall be taken
      into account in determining the amount or value of any payment or
      license.
 .
      8.4. In the event of termination under Sections 8.1 or 8.2 above,
      all end user license agreements (excluding distributors and resellers)
      which have been validly granted by You or any distributor hereunder
      prior to termination shall survive termination.
 .
 9. LIMITATION OF LIABILITY.
 .
      UNDER NO CIRCUMSTANCES AND UNDER NO LEGAL THEORY, WHETHER TORT
      (INCLUDING NEGLIGENCE), CONTRACT, OR OTHERWISE, SHALL YOU, THE INITIAL
      DEVELOPER, ANY OTHER CONTRIBUTOR, OR ANY DISTRIBUTOR OF COVERED CODE,
      OR ANY SUPPLIER OF ANY OF SUCH PARTIES, BE LIABLE TO ANY PERSON FOR
      ANY INDIRECT, SPECIAL, INCIDENTAL, OR CONSEQUENTIAL DAMAGES OF ANY
      CHARACTER INCLUDING, WITHOUT LIMITATION, DAMAGES FOR LOSS OF GOODWILL,
      WORK STOPPAGE, COMPUTER FAILURE OR MALFUNCTION, OR ANY AND ALL OTHER
      COMMERCIAL DAMAGES OR LOSSES, EVEN IF SUCH PARTY SHALL HAVE BEEN
      INFORMED OF THE POSSIBILITY OF SUCH DAMAGES. THIS LIMITATION OF
      LIABILITY SHALL NOT APPLY TO LIABILITY FOR DEATH OR PERSONAL INJURY
      RESULTING FROM SUCH PARTY'S NEGLIGENCE TO THE EXTENT APPLICABLE LAW
      PROHIBITS SUCH LIMITATION. SOME JURISDICTIONS DO NOT ALLOW THE
      EXCLUSION OR LIMITATION OF INCIDENTAL OR CONSEQUENTIAL DAMAGES, SO
      THIS EXCLUSION AND LIMITATION MAY NOT APPLY TO YOU.
 .
 10. U.S. GOVERNMENT END USERS.
 .
      The Covered Code is a "commercial item," as that term is defined in
      48 C.F.R. 2.101 (Oct. 1995), consisting of "commercial computer
      software" and "commercial computer software documentation," as such
      terms are used in 48 C.F.R. 12.212 (Sept. 1995). Consistent with 48
      C.F.R. 12.212 and 48 C.F.R. 227.7202-1 through 227.7202-4 (June 1995),
      all U.S. Government End Users acquire Covered Code with only those
      rights set forth herein.
 .
 11. MISCELLANEOUS.
 .
      This License represents the complete agreement concerning subject
      matter hereof. If any provision of this License is held to be
      unenforceable, such provision shall be reformed only to the extent
      necessary to make it enforceable. This License shall be governed by
      California law provisions (except to the extent applicable law, if
      any, provides otherwise), excluding its conflict-of-law provisions.
      With respect to disputes in which at least one party is a citizen of,
      or an entity chartered or registered to do business in the United
      States of America, any litigation relating to this License shall be
      subject to the jurisdiction of the Federal Courts of the Northern
      District of California, with venue lying in Santa Clara County,
      California, with the losing party responsible for costs, including
      without limitation, court costs and reasonable attorneys' fees and
      expenses. The application of the United Nations Convention on
      Contracts for the International Sale of Goods is expressly excluded.
      Any law or regulation which provides that the language of a contract
      shall be construed against the drafter shall not apply to this
      License.
 .
 12. RESPONSIBILITY FOR CLAIMS.
 .
      As between Initial Developer and the Contributors, each party is
      responsible for claims and damages arising, directly or indirectly,
      out of its utilization of rights under this License and You agree to
      work with Initial Developer and Contributors to distribute such
      responsibility on an equitable basis. Nothing herein is intended or
      shall be deemed to constitute any admission of liability.
 .
 13. MULTIPLE-LICENSED CODE.
 .
      Initial Developer may designate portions of the Covered Code as
      "Multiple-Licensed". "Multiple-Licensed" means that the Initial
      Developer permits you to utilize portions of the Covered Code under
      Your choice of the NPL or the alternative licenses, if any, specified
      by the Initial Developer in the file described in Exhibit A.
 .
 EXHIBIT A -Mozilla Public License.
 .
      ``The contents of this file are subject to the Mozilla Public License
      Version 1.1 (the "License"); you may not use this file except in
      compliance with the License. You may obtain a copy of the License at
      http://www.mozilla.org/MPL/
 .
      Software distributed under the License is distributed on an "AS IS"
      basis, WITHOUT WARRANTY OF ANY KIND, either express or implied. See the
      License for the specific language governing rights and limitations
      under the License.
 .
      The Original Code is ______________________________________.
 .
      The Initial Developer of the Original Code is ________________________.
      Portions created by ______________________ are Copyright (C) ______
      _______________________. All Rights Reserved.
 .
      Contributor(s): ______________________________________.
 .
      Alternatively, the contents of this file may be used under the terms
      of the _____ license (the "[___] License"), in which case the
      provisions of [______] License are applicable instead of those
      above. If you wish to allow use of your version of this file only
      under the terms of the [____] License and not to allow others to use
      your version of this file under the MPL, indicate your decision by
      deleting the provisions above and replace them with the notice and
      other provisions required by the [___] License. If you do not delete
      the provisions above, a recipient may use your version of this file
      under either the MPL or the [___] License."
 .
      [NOTE: The text of this Exhibit A may differ slightly from the text of
      the notices in the Source Code files of the Original Code. You should
      use the text of this Exhibit A rather than the text found in the
      Original Code Source Code for Your Modifications.]
 .
      ----------------------------------------------------------------------
 .
      AMENDMENTS
 .
      The Netscape Public License Version 1.1 ("NPL") consists of the
      Mozilla Public License Version 1.1 with the following Amendments,
      including Exhibit A-Netscape Public License. Files identified with
      "Exhibit A-Netscape Public License" are governed by the Netscape
      Public License Version 1.1.
 .
      Additional Terms applicable to the Netscape Public License.
           I. Effect.
           These additional terms described in this Netscape Public
           License -- Amendments shall apply to the Mozilla Communicator
           client code and to all Covered Code under this License.
 .
           II. "Netscape's Branded Code" means Covered Code that Netscape
           distributes and/or permits others to distribute under one or more
           trademark(s) which are controlled by Netscape but which are not
           licensed for use under this License.
 .
           III. Netscape and logo.
           This License does not grant any rights to use the trademarks
           "Netscape", the "Netscape N and horizon" logo or the "Netscape
           lighthouse" logo, "Netcenter", "Gecko", "Java" or "JavaScript",
           "Smart Browsing" even if such marks are included in the Original
           Code or Modifications.
 .
           IV. Inability to Comply Due to Contractual Obligation.
           Prior to licensing the Original Code under this License, Netscape
           has licensed third party code for use in Netscape's Branded Code.
           To the extent that Netscape is limited contractually from making
           such third party code available under this License, Netscape may
           choose to reintegrate such code into Covered Code without being
           required to distribute such code in Source Code form, even if
           such code would otherwise be considered "Modifications" under
           this License.
 .
           V. Use of Modifications and Covered Code by Initial Developer.
                V.1. In General.
                The obligations of Section 3 apply to Netscape, except to
                the extent specified in this Amendment, Section V.2 and V.3.
 .
                V.2. Other Products.
                Netscape may include Covered Code in products other than the
                Netscape's Branded Code which are released by Netscape
                during the two (2) years following the release date of the
                Original Code, without such additional products becoming
                subject to the terms of this License, and may license such
                additional products on different terms from those contained
                in this License.
 .
                V.3. Alternative Licensing.
                Netscape may license the Source Code of Netscape's Branded
                Code, including Modifications incorporated therein, without
                such Netscape Branded Code becoming subject to the terms of
                this License, and may license such Netscape Branded Code on
                different terms from those contained in this License.
 .
           VI. Litigation.
           Notwithstanding the limitations of Section 11 above, the
           provisions regarding litigation in Section 11(a), (b) and (c) of
           the License shall apply to all disputes relating to this License.
 .
      EXHIBIT A-Netscape Public License.
 .
           "The contents of this file are subject to the Netscape Public
           License Version 1.1 (the "License"); you may not use this file
           except in compliance with the License. You may obtain a copy of
           the License at http://www.mozilla.org/NPL/
 .
           Software distributed under the License is distributed on an "AS
           IS" basis, WITHOUT WARRANTY OF ANY KIND, either express or
           implied. See the License for the specific language governing
           rights and limitations under the License.
 .
           The Original Code is Mozilla Communicator client code, released
           March 31, 1998.
 .
           The Initial Developer of the Original Code is Netscape
           Communications Corporation. Portions created by Netscape are
           Copyright (C) 1998-1999 Netscape Communications Corporation. All
           Rights Reserved.
 .
           Contributor(s): ______________________________________.
 .
           Alternatively, the contents of this file may be used under the
           terms of the _____ license (the "[___] License"), in which case
           the provisions of [______] License are applicable  instead of
           those above. If you wish to allow use of your version of this
           file only under the terms of the [____] License and not to allow
           others to use your version of this file under the NPL, indicate
           your decision by deleting the provisions above and replace  them
           with the notice and other provisions required by the [___]
           License. If you do not delete the provisions above, a recipient
           may use your version of this file under either the NPL or the
           [___] License."

License: GPL-2+
 This program is free software; you can redistribute it and/or modify
 it under the terms of the GNU General Public License as published by
 the Free Software Foundation; either version 2 of the License, or
 (at your option) any later version.
 .
 This program is distributed in the hope that it will be useful,
 but WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 GNU General Public License for more details.
 .
 You should have received a copy of the GNU General Public License along
 with this program; if not, write to the Free Software Foundation, Inc.,
 51 Franklin Street, Fifth Floor, Boston, MA 02110-1301 USA.
Comment:
 On Debian systems, the complete text of the GNU General Public
 License can be found in the file '/usr/share/common-licenses/GPL-2'.

License: LGPL-2.1+
 This library is free software; you can redistribute it and/or
 modify it under the terms of the GNU Lesser General Public
 License as published by the Free Software Foundation; either
 version 2.1 of the License, or (at your option) any later version.
 .
 This library is distributed in the hope that it will be useful,
 but WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the GNU
 Lesser General Public License for more details.
 .
 You should have received a copy of the GNU Lesser General Public
 License along with this library; if not, write to the Free Software
 Foundation, Inc., 51 Franklin Street, Fifth Floor, Boston, MA  02110-1301  USA
Comment:
 On Debian systems, the complete text of the GNU General Public
 License can be found in the file '/usr/share/common-licenses/LGPL-2.1'.

License: CC-BY-SA-4.0
 Attribution-ShareAlike 4.0 International
 .
 =======================================================================
 .
 Creative Commons Corporation ("Creative Commons") is not a law firm and
 does not provide legal services or legal advice. Distribution of
 Creative Commons public licenses does not create a lawyer-client or
 other relationship. Creative Commons makes its licenses and related
 information available on an "as-is" basis. Creative Commons gives no
 warranties regarding its licenses, any material licensed under their
 terms and conditions, or any related information. Creative Commons
 disclaims all liability for damages resulting from their use to the
 fullest extent possible.
 .
 Using Creative Commons Public Licenses
 .
 Creative Commons public licenses provide a standard set of terms and
 conditions that creators and other rights holders may use to share
 original works of authorship and other material subject to copyright
 and certain other rights specified in the public license below. The
 following considerations are for informational purposes only, are not
 exhaustive, and do not form part of our licenses.
 .
      Considerations for licensors: Our public licenses are
      intended for use by those authorized to give the public
      permission to use material in ways otherwise restricted by
      copyright and certain other rights. Our licenses are
      irrevocable. Licensors should read and understand the terms
      and conditions of the license they choose before applying it.
      Licensors should also secure all rights necessary before
      applying our licenses so that the public can reuse the
      material as expected. Licensors should clearly mark any
      material not subject to the license. This includes other CC-
      licensed material, or material used under an exception or
      limitation to copyright. More considerations for licensors:
        wiki.creativecommons.org/Considerations_for_licensors
 .
      Considerations for the public: By using one of our public
      licenses, a licensor grants the public permission to use the
      licensed material under specified terms and conditions. If
      the licensor's permission is not necessary for any reason--for
      example, because of any applicable exception or limitation to
      copyright--then that use is not regulated by the license. Our
      licenses grant only permissions under copyright and certain
      other rights that a licensor has authority to grant. Use of
      the licensed material may still be restricted for other
      reasons, including because others have copyright or other
      rights in the material. A licensor may make special requests,
      such as asking that all changes be marked or described.
      Although not required by our licenses, you are encouraged to
      respect those requests where reasonable. More_considerations
      for the public:
        wiki.creativecommons.org/Considerations_for_licensees
 .
 =======================================================================
 .
 Creative Commons Attribution-ShareAlike 4.0 International Public
 License
 .
 By exercising the Licensed Rights (defined below), You accept and agree
 to be bound by the terms and conditions of this Creative Commons
 Attribution-ShareAlike 4.0 International Public License ("Public
 License"). To the extent this Public License may be interpreted as a
 contract, You are granted the Licensed Rights in consideration of Your
 acceptance of these terms and conditions, and the Licensor grants You
 such rights in consideration of benefits the Licensor receives from
 making the Licensed Material available under these terms and
 conditions.
 .
 .
 Section 1 -- Definitions.
 .
   a. Adapted Material means material subject to Copyright and Similar
      Rights that is derived from or based upon the Licensed Material
      and in which the Licensed Material is translated, altered,
      arranged, transformed, or otherwise modified in a manner requiring
      permission under the Copyright and Similar Rights held by the
      Licensor. For purposes of this Public License, where the Licensed
      Material is a musical work, performance, or sound recording,
      Adapted Material is always produced where the Licensed Material is
      synched in timed relation with a moving image.
 .
   b. Adapter's License means the license You apply to Your Copyright
      and Similar Rights in Your contributions to Adapted Material in
      accordance with the terms and conditions of this Public License.
 .
   c. BY-SA Compatible License means a license listed at
      creativecommons.org/compatiblelicenses, approved by Creative
      Commons as essentially the equivalent of this Public License.
 .
   d. Copyright and Similar Rights means copyright and/or similar rights
      closely related to copyright including, without limitation,
      performance, broadcast, sound recording, and Sui Generis Database
      Rights, without regard to how the rights are labeled or
      categorized. For purposes of this Public License, the rights
      specified in Section 2(b)(1)-(2) are not Copyright and Similar
      Rights.
 .
   e. Effective Technological Measures means those measures that, in the
      absence of proper authority, may not be circumvented under laws
      fulfilling obligations under Article 11 of the WIPO Copyright
      Treaty adopted on December 20, 1996, and/or similar international
      agreements.
 .
   f. Exceptions and Limitations means fair use, fair dealing, and/or
      any other exception or limitation to Copyright and Similar Rights
      that applies to Your use of the Licensed Material.
 .
   g. License Elements means the license attributes listed in the name
      of a Creative Commons Public License. The License Elements of this
      Public License are Attribution and ShareAlike.
 .
   h. Licensed Material means the artistic or literary work, database,
      or other material to which the Licensor applied this Public
      License.
 .
   i. Licensed Rights means the rights granted to You subject to the
      terms and conditions of this Public License, which are limited to
      all Copyright and Similar Rights that apply to Your use of the
      Licensed Material and that the Licensor has authority to license.
 .
   j. Licensor means the individual(s) or entity(ies) granting rights
      under this Public License.
 .
   k. Share means to provide material to the public by any means or
      process that requires permission under the Licensed Rights, such
      as reproduction, public display, public performance, distribution,
      dissemination, communication, or importation, and to make material
      available to the public including in ways that members of the
      public may access the material from a place and at a time
      individually chosen by them.
 .
   l. Sui Generis Database Rights means rights other than copyright
      resulting from Directive 96/9/EC of the European Parliament and of
      the Council of 11 March 1996 on the legal protection of databases,
      as amended and/or succeeded, as well as other essentially
      equivalent rights anywhere in the world.
 .
   m. You means the individual or entity exercising the Licensed Rights
      under this Public License. Your has a corresponding meaning.
 .
 .
 Section 2 -- Scope.
 .
   a. License grant.
 .
        1. Subject to the terms and conditions of this Public License,
           the Licensor hereby grants You a worldwide, royalty-free,
           non-sublicensable, non-exclusive, irrevocable license to
           exercise the Licensed Rights in the Licensed Material to:
 .
             a. reproduce and Share the Licensed Material, in whole or
                in part; and
 .
             b. produce, reproduce, and Share Adapted Material.
 .
        2. Exceptions and Limitations. For the avoidance of doubt, where
           Exceptions and Limitations apply to Your use, this Public
           License does not apply, and You do not need to comply with
           its terms and conditions.
 .
        3. Term. The term of this Public License is specified in Section
           6(a).
 .
        4. Media and formats; technical modifications allowed. The
           Licensor authorizes You to exercise the Licensed Rights in
           all media and formats whether now known or hereafter created,
           and to make technical modifications necessary to do so. The
           Licensor waives and/or agrees not to assert any right or
           authority to forbid You from making technical modifications
           necessary to exercise the Licensed Rights, including
           technical modifications necessary to circumvent Effective
           Technological Measures. For purposes of this Public License,
           simply making modifications authorized by this Section 2(a)
           (4) never produces Adapted Material.
 .
        5. Downstream recipients.
 .
             a. Offer from the Licensor -- Licensed Material. Every
                recipient of the Licensed Material automatically
                receives an offer from the Licensor to exercise the
                Licensed Rights under the terms and conditions of this
                Public License.
 .
             b. Additional offer from the Licensor -- Adapted Material.
                Every recipient of Adapted Material from You
                automatically receives an offer from the Licensor to
                exercise the Licensed Rights in the Adapted Material
                under the conditions of the Adapter's License You apply.
 .
             c. No downstream restrictions. You may not offer or impose
                any additional or different terms or conditions on, or
                apply any Effective Technological Measures to, the
                Licensed Material if doing so restricts exercise of the
                Licensed Rights by any recipient of the Licensed
                Material.
 .
        6. No endorsement. Nothing in this Public License constitutes or
           may be construed as permission to assert or imply that You
           are, or that Your use of the Licensed Material is, connected
           with, or sponsored, endorsed, or granted official status by,
           the Licensor or others designated to receive attribution as
           provided in Section 3(a)(1)(A)(i).
 .
   b. Other rights.
 .
        1. Moral rights, such as the right of integrity, are not
           licensed under this Public License, nor are publicity,
           privacy, and/or other similar personality rights; however, to
           the extent possible, the Licensor waives and/or agrees not to
           assert any such rights held by the Licensor to the limited
           extent necessary to allow You to exercise the Licensed
           Rights, but not otherwise.
 .
        2. Patent and trademark rights are not licensed under this
           Public License.
 .
        3. To the extent possible, the Licensor waives any right to
           collect royalties from You for the exercise of the Licensed
           Rights, whether directly or through a collecting society
           under any voluntary or waivable statutory or compulsory
           licensing scheme. In all other cases the Licensor expressly
           reserves any right to collect such royalties.
 .
 .
 Section 3 -- License Conditions.
 .
 Your exercise of the Licensed Rights is expressly made subject to the
 following conditions.
 .
   a. Attribution.
 .
        1. If You Share the Licensed Material (including in modified
           form), You must:
 .
             a. retain the following if it is supplied by the Licensor
                with the Licensed Material:
 .
                  i. identification of the creator(s) of the Licensed
                     Material and any others designated to receive
                     attribution, in any reasonable manner requested by
                     the Licensor (including by pseudonym if
                     designated);
 .
                 ii. a copyright notice;
 .
                iii. a notice that refers to this Public License;
 .
                 iv. a notice that refers to the disclaimer of
                     warranties;
 .
                  v. a URI or hyperlink to the Licensed Material to the
                     extent reasonably practicable;
 .
             b. indicate if You modified the Licensed Material and
                retain an indication of any previous modifications; and
 .
             c. indicate the Licensed Material is licensed under this
                Public License, and include the text of, or the URI or
                hyperlink to, this Public License.
 .
        2. You may satisfy the conditions in Section 3(a)(1) in any
           reasonable manner based on the medium, means, and context in
           which You Share the Licensed Material. For example, it may be
           reasonable to satisfy the conditions by providing a URI or
           hyperlink to a resource that includes the required
           information.
 .
        3. If requested by the Licensor, You must remove any of the
           information required by Section 3(a)(1)(A) to the extent
           reasonably practicable.
 .
   b. ShareAlike.
 .
      In addition to the conditions in Section 3(a), if You Share
      Adapted Material You produce, the following conditions also apply.
 .
        1. The Adapter's License You apply must be a Creative Commons
           license with the same License Elements, this version or
           later, or a BY-SA Compatible License.
 .
        2. You must include the text of, or the URI or hyperlink to, the
           Adapter's License You apply. You may satisfy this condition
           in any reasonable manner based on the medium, means, and
           context in which You Share Adapted Material.
 .
        3. You may not offer or impose any additional or different terms
           or conditions on, or apply any Effective Technological
           Measures to, Adapted Material that restrict exercise of the
           rights granted under the Adapter's License You apply.
 .
 .
 Section 4 -- Sui Generis Database Rights.
 .
 Where the Licensed Rights include Sui Generis Database Rights that
 apply to Your use of the Licensed Material:
 .
   a. for the avoidance of doubt, Section 2(a)(1) grants You the right
      to extract, reuse, reproduce, and Share all or a substantial
      portion of the contents of the database;
 .
   b. if You include all or a substantial portion of the database
      contents in a database in which You have Sui Generis Database
      Rights, then the database in which You have Sui Generis Database
      Rights (but not its individual contents) is Adapted Material,
 .
      including for purposes of Section 3(b); and
   c. You must comply with the conditions in Section 3(a) if You Share
      all or a substantial portion of the contents of the database.
 .
 For the avoidance of doubt, this Section 4 supplements and does not
 replace Your obligations under this Public License where the Licensed
 Rights include other Copyright and Similar Rights.
 .
 .
 Section 5 -- Disclaimer of Warranties and Limitation of Liability.
 .
   a. UNLESS OTHERWISE SEPARATELY UNDERTAKEN BY THE LICENSOR, TO THE
      EXTENT POSSIBLE, THE LICENSOR OFFERS THE LICENSED MATERIAL AS-IS
      AND AS-AVAILABLE, AND MAKES NO REPRESENTATIONS OR WARRANTIES OF
      ANY KIND CONCERNING THE LICENSED MATERIAL, WHETHER EXPRESS,
      IMPLIED, STATUTORY, OR OTHER. THIS INCLUDES, WITHOUT LIMITATION,
      WARRANTIES OF TITLE, MERCHANTABILITY, FITNESS FOR A PARTICULAR
      PURPOSE, NON-INFRINGEMENT, ABSENCE OF LATENT OR OTHER DEFECTS,
      ACCURACY, OR THE PRESENCE OR ABSENCE OF ERRORS, WHETHER OR NOT
      KNOWN OR DISCOVERABLE. WHERE DISCLAIMERS OF WARRANTIES ARE NOT
      ALLOWED IN FULL OR IN PART, THIS DISCLAIMER MAY NOT APPLY TO YOU.
 .
   b. TO THE EXTENT POSSIBLE, IN NO EVENT WILL THE LICENSOR BE LIABLE
      TO YOU ON ANY LEGAL THEORY (INCLUDING, WITHOUT LIMITATION,
      NEGLIGENCE) OR OTHERWISE FOR ANY DIRECT, SPECIAL, INDIRECT,
      INCIDENTAL, CONSEQUENTIAL, PUNITIVE, EXEMPLARY, OR OTHER LOSSES,
      COSTS, EXPENSES, OR DAMAGES ARISING OUT OF THIS PUBLIC LICENSE OR
      USE OF THE LICENSED MATERIAL, EVEN IF THE LICENSOR HAS BEEN
      ADVISED OF THE POSSIBILITY OF SUCH LOSSES, COSTS, EXPENSES, OR
      DAMAGES. WHERE A LIMITATION OF LIABILITY IS NOT ALLOWED IN FULL OR
      IN PART, THIS LIMITATION MAY NOT APPLY TO YOU.
 .
   c. The disclaimer of warranties and limitation of liability provided
      above shall be interpreted in a manner that, to the extent
      possible, most closely approximates an absolute disclaimer and
      waiver of all liability.
 .
 .
 Section 6 -- Term and Termination.
 .
   a. This Public License applies for the term of the Copyright and
      Similar Rights licensed here. However, if You fail to comply with
      this Public License, then Your rights under this Public License
      terminate automatically.
 .
   b. Where Your right to use the Licensed Material has terminated under
      Section 6(a), it reinstates:
 .
        1. automatically as of the date the violation is cured, provided
           it is cured within 30 days of Your discovery of the
           violation; or
 .
        2. upon express reinstatement by the Licensor.
 .
      For the avoidance of doubt, this Section 6(b) does not affect any
      right the Licensor may have to seek remedies for Your violations
      of this Public License.
 .
   c. For the avoidance of doubt, the Licensor may also offer the
      Licensed Material under separate terms or conditions or stop
      distributing the Licensed Material at any time; however, doing so
      will not terminate this Public License.
 .
   d. Sections 1, 5, 6, 7, and 8 survive termination of this Public
      License.
 .
 .
 Section 7 -- Other Terms and Conditions.
 .
   a. The Licensor shall not be bound by any additional or different
      terms or conditions communicated by You unless expressly agreed.
 .
   b. Any arrangements, understandings, or agreements regarding the
      Licensed Material not stated herein are separate from and
      independent of the terms and conditions of this Public License.
 .
 .
 Section 8 -- Interpretation.
 .
   a. For the avoidance of doubt, this Public License does not, and
      shall not be interpreted to, reduce, limit, restrict, or impose
      conditions on any use of the Licensed Material that could lawfully
      be made without permission under this Public License.
 .
   b. To the extent possible, if any provision of this Public License is
      deemed unenforceable, it shall be automatically reformed to the
      minimum extent necessary to make it enforceable. If the provision
      cannot be reformed, it shall be severed from this Public License
      without affecting the enforceability of the remaining terms and
      conditions.
 .
   c. No term or condition of this Public License will be waived and no
      failure to comply consented to unless expressly agreed to by the
      Licensor.
 .
   d. Nothing in this Public License constitutes or may be interpreted
      as a limitation upon, or waiver of, any privileges and immunities
      that apply to the Licensor or You, including from the legal
      processes of any jurisdiction or authority.
 .
 .
 =======================================================================
 .
 Creative Commons is not a party to its public licenses.
 Notwithstanding, Creative Commons may elect to apply one of its public
 licenses to material it publishes and in those instances will be
 considered the "Licensor." Except for the limited purpose of indicating
 that material is shared under a Creative Commons public license or as
 otherwise permitted by the Creative Commons policies published at
 creativecommons.org/policies, Creative Commons does not authorize the
 use of the trademark "Creative Commons" or any other trademark or logo
 of Creative Commons without its prior written consent including,
 without limitation, in connection with any unauthorized modifications
 to any of its public licenses or any other arrangements,
 understandings, or agreements concerning use of licensed material. For
 the avoidance of doubt, this paragraph does not form part of the public
 licenses.
 .
 Creative Commons may be contacted at creativecommons.org.

==============================================================================
Norwegian (nb-NO-3-0.bdic) - GPL-2.0
==============================================================================

From the reviewed copyright file of the package:

Files: dictionaries/no/*
Copyright: The spell-norwegian project, <URL:https://alioth.debian.org/projects/spell-norwegian/>
License: GPL-2

==============================================================================
Polish (pl-PL-3-0.bdic) - GPL OR LGPL OR MPL OR Apache-2.0 OR CC-SA-1.0
==============================================================================

From the reviewed copyright file of the package:

Files: dictionaries/pl_PL/*
Copyright: Marek Futrega <futrega@gmail.com>
License: GPL or LGPL or MPL or Apache-2.0 or CC-SA-1.0

==============================================================================
Brazilian Portuguese (pt-BR-3-0.bdic) - LGPL-3.0 OR MPL
==============================================================================

From the reviewed copyright file of the package:

Files: dictionaries/pt_BR/*
Copyright: 2006-2013 Raimundo Santos Moura <raimundo.smoura@gmail.com>
License: LGPL-3 or MPL

==============================================================================
Slovak (sk-SK-3-0.bdic) - GPL-2.0 OR LGPL-2.1 OR MPL-1.1
==============================================================================

From the reviewed copyright file of the package:

Files: dictionaries/sk_SK/*
Copyright: sk-spell (http://sk-spell.sk.cx/)
License: GPL-2 or LGPL-2.1 or MPL-1.1

==============================================================================
Ukrainian (uk-UA-5-0.bdic) - GPL-2.0-or-later OR LGPL-2.1-or-later OR MPL-1.1
==============================================================================

From the reviewed copyright file of the package:

Files: dictionaries/uk_UA/*
Copyright: 1999 Vladimir Yakovchuk
           1999 Oleg Podgurniy
           2001 Dmytro Kovalyov
           2001 Maksym Polyakov <polyama@auburn.edu>
           2001 Andriy Rysin
           2002 Valentyn Solomko
           2002 Volodymyr M. Lisivka
           2005-2009 Andriy Rysin
           2005 Eugeniy Meshcheryakov
           2005 Dmytro Kovalyov
           2006-2009 Andriy Rysin
License: GPL-2+ or LGPL-2.1+ or MPL-1.1

==============================================================================
Vietnamese (vi-VN-3-0.bdic) - GPL-2.0
==============================================================================

From the reviewed copyright file of the package:

Files: dictionaries/vi/*
Copyright: Ivan Garcia <capiscuas@gmail.com>
           Nguyễn Xuân Minh <mxn@zoomtown.com>
License: GPL-2
