# Cooked Recipe Capture

Load this folder as an unpacked extension from Dia or Chrome’s extension manager. Click **Capture recipe in Cooked** in the toolbar to send the visible text from the current page’s main content. You can also select the ingredients and instructions, then right-click and choose **Send recipe text to Cooked**.

If the page also publishes its recipe as data (most big recipe sites), Cooked reads it from the link, which is faster and needs no AI to read the recipe. The text goes along and is offered when the site refuses Cooked. Selected text is always sent as it is.

On a YouTube watch page, the toolbar button expands the description and reads the video's existing captions when YouTube offers a transcript. Cooked opens both with the video link for review. If captions are unavailable, it can still use the description.

The extension reads the current tab when you click the toolbar button. It opens Cooked with up to 40,000 characters in the URL fragment. Cooked removes that fragment before showing the import form and sends the text to its importer when you submit it. Pages with too little accessible text open the link importer instead.

The destination must run a Cooked build that supports `#capture`. For local testing, use a copy of the extension with `cookedOrigin` set to the local Cooked origin.
