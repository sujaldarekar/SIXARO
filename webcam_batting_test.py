
from game.webcam_batting import WebcamBatting


def main():

    webcam = WebcamBatting()

    try:

        while webcam.running:

            result = webcam.update()

            if result is None:
                break

    finally:
        webcam.close()


if __name__ == "__main__":
    main()
