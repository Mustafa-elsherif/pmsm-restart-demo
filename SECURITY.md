# Security

The page is static and runs the model in the browser. It loads only its own files: a Content Security Policy allows scripts, styles, fonts, images and the model file from the site itself and nothing else, there are no inline scripts or event handlers, and neither the readings nor a log you open ever leave the browser. A saved table is written by the browser itself.

To report a problem privately, use the repository's **Security** tab and choose **Report a vulnerability**.
