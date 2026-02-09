import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

@Injectable()
export class SmsService {
  private readonly logger = new Logger(SmsService.name);

  constructor(private readonly configService: ConfigService) {}

  async send(mobile: string, message: string): Promise<any> {
    // const baseUrl = this.configService.get<string>('SMS_BASE_URL');

    // if (!baseUrl) {
    //   throw new Error('SMS_BASE_URL not configured');
    // }

    // try {
    //   const response = await axios.get(baseUrl, {
    //     params: {
    //       authkey: this.configService.get('SMS_AUTH_KEY'),
    //       mobiles: mobile,                 // 10-digit number
    //       sender: this.configService.get('SMS_SENDER'),
    //       route: Number(this.configService.get('SMS_ROUTE')),
    //       country: Number(this.configService.get('SMS_COUNTRY')),
    //       DLT_TE_ID: this.configService.get('SMS_DLT_TE_ID'),
    //       message,
    //     },
    //     timeout: 5000,
    //   });

    //   this.logger.log(`SMS API response for ${mobile}: ${JSON.stringify(response.data)}`);
    //   return response.data;
    // } catch (error) {
    //   this.logger.error(
    //     `Failed to send SMS to ${mobile}`,
    //     error?.message || error,
    //   );
    //   throw new Error('SMS sending failed');
    // }
  }
}
