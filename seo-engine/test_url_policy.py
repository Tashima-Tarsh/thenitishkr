import unittest
from url_policy import validate_extract_url

class ExtractPolicyTest(unittest.TestCase):
    def test_reject_non_site_or_non_https(self):
        for url in ("http://thenitishkr.in/", "https://127.0.0.1/", "https://169.254.169.254/", "https://example.com/", "https://thenitishkr.in.evil.test/", "https://thenitishkr.in:444/", "https://user@thenitishkr.in/"):
            with self.subTest(url=url), self.assertRaises(ValueError):
                validate_extract_url(url)

    def test_allow_secure_site_url(self):
        self.assertEqual(validate_extract_url("https://thenitishkr.in/news/?q=1#section"), "https://thenitishkr.in/news/?q=1")
        self.assertEqual(validate_extract_url("https://www.thenitishkr.in/news/"), "https://www.thenitishkr.in/news/")

if __name__ == "__main__":
    unittest.main()
